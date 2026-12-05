import { Column, Entity, PrimaryColumn, Unique } from 'typeorm'

@Entity('system_settings')
@Unique('uq_system_settings_1', ['setting_key'])
export class SystemSettingsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  setting_key!: string

  @Column('text')
  setting_value!: string

  @Column('text')
  description!: string
}
