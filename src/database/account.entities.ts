import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { numericValue } from './values'

@Entity('customer_profiles')
@Unique('uq_customer_profiles_1', ['user_id'])
@Check('ck_customer_profiles_1', "gender IN ('MALE', 'FEMALE')")
@Check('ck_customer_profiles_2', 'height_cm >= 0')
@Check('ck_customer_profiles_3', 'weight_kg >= 0')
@Check(
  'ck_customer_profiles_4',
  "activity_level IN ('SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE')",
)
@Check('ck_customer_profiles_5', "goal IN ('LOSE_WEIGHT', 'MAINTAIN', 'GAIN_MUSCLE')")
export class CustomerProfilesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  user_id!: string

  @ManyToOne('UsersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_customer_profiles_user' })
  user_relation?: import('./auth.entities').UsersEntity | null

  @Column('text', { nullable: true })
  gender!: string | null

  @Column('date', { nullable: true })
  birth_date!: string | null

  @Column('numeric', { nullable: true, transformer: numericValue })
  height_cm!: number | null

  @Column('numeric', { nullable: true, transformer: numericValue })
  weight_kg!: number | null

  @Column('text', { nullable: true })
  activity_level!: string | null

  @Column('text', { nullable: true })
  goal!: string | null
}

@Entity('customer_addresses')
@Check('ck_customer_addresses_1', 'display_order >= 0')
@Index('uq_customer_addresses_active_1', ['customer_profile_id'], { unique: true, where: 'is_default' })
export class CustomerAddressesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  customer_profile_id!: string

  @ManyToOne('CustomerProfilesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'customer_profile_id',
    foreignKeyConstraintName: 'fk_customer_addresses_customer_profile',
  })
  customer_profile_relation?: CustomerProfilesEntity | null

  @Column('text')
  delivery_zone_id!: string

  @ManyToOne('DeliveryZonesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'delivery_zone_id', foreignKeyConstraintName: 'fk_customer_addresses_delivery_zone' })
  delivery_zone_relation?: import('./catalog.entities').DeliveryZonesEntity | null

  @Column('text')
  recipient_name!: string

  @Column('text')
  phone!: string

  @Column('text')
  address_line!: string

  @Column('boolean')
  is_default!: boolean

  @Column('integer')
  display_order!: number
}

@Entity('customer_allergies')
@Unique('uq_customer_allergies_1', ['customer_profile_id', 'allergen_id'])
export class CustomerAllergiesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  customer_profile_id!: string

  @ManyToOne('CustomerProfilesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'customer_profile_id',
    foreignKeyConstraintName: 'fk_customer_allergies_customer_profile',
  })
  customer_profile_relation?: CustomerProfilesEntity | null

  @Column('text')
  allergen_id!: string

  @ManyToOne('AllergensEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'allergen_id', foreignKeyConstraintName: 'fk_customer_allergies_allergen' })
  allergen_relation?: import('./catalog.entities').AllergensEntity | null
}
