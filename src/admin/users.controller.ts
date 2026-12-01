import { BadRequestException, Body, ConflictException, Controller, Get, Header, HttpCode, Injectable, NotFoundException, OnModuleInit, Param, Patch, Post, Put, Headers, ServiceUnavailableException } from '@nestjs/common'
import { randomBytes, randomUUID, createHash, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { createTransport } from 'nodemailer'
import { OperationsService } from './operations.service'
import type { AccountState } from '../account/account.service'
import type { RoleCode, UserStatus } from '../account/types'
import type { AdminUserItem } from './catalog-types'
import { DatabaseService } from '../database.service'

const roles:Record<RoleCode,string>={CUSTOMER:'Khách hàng',ADMIN:'Quản trị viên',CSKH:'CSKH',WAREHOUSE:'Kho',KITCHEN:'Bếp',PACKER:'Đóng gói'}
const derive=promisify(scrypt)
async function hashPassword(password:string){
  const salt=randomBytes(16).toString('hex')
  return salt+':'+((await derive(password,salt,64)) as Buffer).toString('hex')
}
function digest(token:string){return createHash('sha256').update(token).digest('hex')}
function userRow(s:AccountState){return {...s.user,role_code:s.role.code,role_name:s.role.name}}
type UserInput=Pick<AdminUserItem,'email'|'full_name'|'phone'|'status'|'role_code'>

@Controller('admin/users')
export class UsersController {
  constructor(private readonly ops:OperationsService){}
  private async save(h:string,id:string|undefined,b:Partial<UserInput>,partial:boolean){
    const actor=await this.ops.authorize(h,['ADMIN'])
    if(!partial && (typeof b.email!=='string'||!/^\S+@\S+\.\S+$/.test(b.email.trim())||!b.full_name?.trim()||!b.role_code||!b.status))throw new BadRequestException()
    if((b.role_code!==undefined&&!Object.hasOwn(roles,b.role_code))||(b.status!==undefined&&!['ACTIVE','LOCKED','DEACTIVATED'].includes(b.status)))throw new BadRequestException()
    if(id===actor && ((b.role_code&&b.role_code!=='ADMIN')||(b.status&&b.status!=='ACTIVE')))throw new ConflictException('Cannot disable your current admin account')
    const accountId=id??randomUUID()
    try{return await this.ops.update(async (_,client)=>{
      let state:AccountState
      if(id){
        const {rows}=await client.query('SELECT state FROM accounts WHERE id=$1 FOR UPDATE',[id])
        if(!rows.length)throw new NotFoundException()
        state=rows[0].state
      }else{
        state={user:{id:accountId,email:'',full_name:'',role_id:'customer',phone:null,status:'ACTIVE'},
          role:{id:'customer',code:'CUSTOMER',name:roles.CUSTOMER},customer_profile:{id:randomUUID(),user_id:accountId,
          birth_date:null,gender:null,weight_kg:null,height_cm:null,activity_level:null,goal:null},addresses:[],allergies:[],survey:null}
      }
      if(b.role_code){state.role={id:b.role_code.toLowerCase(),code:b.role_code,name:roles[b.role_code]};state.user.role_id=state.role.id}
      if(b.status)state.user.status=b.status
      if(!partial){state.user.email=b.email!.trim().toLowerCase();state.user.full_name=b.full_name!.trim();state.user.phone=b.phone??null}
      if(id)await client.query('UPDATE accounts SET email=$1,state=$2 WHERE id=$3',[state.user.email,state,id])
      else await client.query('INSERT INTO accounts(id,email,password_hash,state) VALUES($1,$2,$3,$4)',[accountId,state.user.email,await hashPassword(randomBytes(32).toString('hex')),state])
      if(id && id!==actor)await client.query('DELETE FROM sessions WHERE account_id=$1',[id])
      return userRow(state)
    })}catch(e){if((e as {code?:string}).code==='23505')throw new ConflictException('Email already registered');throw e}
  }
  @Post()
  create(@Headers('authorization') h:string,@Body() b:UserInput){return this.save(h,undefined,b,false)}
  @Put(':id')
  update(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:UserInput){return this.save(h,id,b,false)}
  @Patch(':id') @HttpCode(204)
  async permissions(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:Partial<UserInput>){await this.save(h,id,b,true)}
}

@Controller('auth')
export class PasswordController implements OnModuleInit {
  constructor(private readonly db:DatabaseService){}
  async onModuleInit(){await this.db.pool.query('CREATE TABLE IF NOT EXISTS password_resets(account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, issued_at timestamptz NOT NULL DEFAULT now())')}
  @Post('forgot-password')
  async request(@Body('email') raw:string){
    if(typeof raw!=='string'||!/^\S+@\S+\.\S+$/.test(raw.trim()))throw new BadRequestException('Invalid email')
    if(!process.env.SMTP_HOST||!process.env.MAIL_FROM||!process.env.PUBLIC_API_URL)throw new ServiceUnavailableException('Chưa cấu hình SMTP hoặc PUBLIC_API_URL.')
    const email=raw.trim().toLowerCase(), token=randomBytes(32).toString('hex')
    const {rowCount}=await this.db.pool.query(`INSERT INTO password_resets(account_id,token_hash,expires_at)
      SELECT id,$2,now()+interval '20 minutes' FROM accounts WHERE email=$1 AND state->'user'->>'status'='ACTIVE'
      ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,issued_at=now()
      WHERE password_resets.issued_at < now()-interval '1 minute'`,[email,digest(token)])
    if(rowCount){
      const mail=createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_PORT==='465',
        requireTLS:process.env.SMTP_PORT!=='465',auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}:undefined})
      const url=process.env.PUBLIC_API_URL.replace(/\/$/,'')+'/auth/reset-password#'+token
      try{await mail.sendMail({from:process.env.MAIL_FROM,to:email,subject:'EatClean – đặt lại mật khẩu',text:'Mở liên kết trong 20 phút để đặt lại mật khẩu: '+url})}
      catch{await this.db.pool.query('DELETE FROM password_resets WHERE token_hash=$1',[digest(token)]);throw new ServiceUnavailableException('Không thể gửi email.')}
    }
    return {email,message:'Nếu tài khoản đang hoạt động, hướng dẫn sẽ được gửi qua email.'}
  }
  @Get('reset-password') @Header('content-type','text/html; charset=utf-8') @Header('Cache-Control','no-store')
  form(){return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Đặt lại mật khẩu EatClean</title><form method="post"><h1>Đặt lại mật khẩu EatClean</h1><label>Mật khẩu mới <input type="password" name="password" minlength="8" maxlength="256" required autocomplete="new-password"></label><input type="hidden" name="token"><button>Lưu mật khẩu</button></form><script>document.forms[0].elements.token.value=location.hash.slice(1);history.replaceState(null,'',location.pathname)</script></html>`}
  @Post('reset-password')
  async reset(@Body() b:{password:string;token:string}){
    if(typeof b.password!=='string'||b.password.length<8||b.password.length>256||!/^\w{64}$/.test(b.token))throw new BadRequestException()
    const hash=await hashPassword(b.password)
    const {rowCount}=await this.db.pool.query(`WITH used AS (DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING account_id),
      revoked AS (DELETE FROM sessions WHERE account_id IN (SELECT account_id FROM used))
      UPDATE accounts SET password_hash=$2 WHERE id IN (SELECT account_id FROM used)`,[digest(b.token),hash])
    if(!rowCount)throw new BadRequestException('Liên kết không hợp lệ hoặc đã hết hạn.')
    return {message:'Đã đổi mật khẩu. Vui lòng đăng nhập lại.'}
  }
}
