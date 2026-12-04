import { createHash, randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'

export const deriveKey = promisify(scrypt)
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = (await deriveKey(password, salt, 64)) as Buffer
  return salt + ':' + key.toString('hex')
}
