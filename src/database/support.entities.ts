import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant, numericValue } from './values'

@Entity('support_cases')
@Unique('uq_support_cases_1', ['case_code'])
@Check('ck_support_cases_1', "case_type IN ('COMPLAINT', 'DELIVERY_FAILED', 'SHORTAGE', 'CANCEL_ADJUST')")
@Check('ck_support_cases_2', "status IN ('OPEN', 'REJECTED', 'RESOLVED')")
@Check('ck_support_cases_3', 'estimated_refund_amount >= 0')
@Check(
  'ck_support_cases_4',
  "(case_type = 'COMPLAINT' AND reason_code IS NOT NULL AND reason_code IN ('MISSING_ITEM','WRONG_ITEM','DAMAGED','QUALITY','OTHER')) OR (case_type = 'SHORTAGE' AND reason_code IS NULL) OR (case_type = 'DELIVERY_FAILED' AND (reason_code IS NULL OR reason_code IN ('CUSTOMER_ABSENT','CARRIER_FAULT','KITCHEN_FAULT'))) OR (case_type = 'CANCEL_ADJUST' AND reason_code IN ('CANCEL_ORDER','RESCHEDULE'))",
)
@Index('uq_support_cases_active_1', ['order_delivery_id'], {
  unique: true,
  where: "case_type = 'COMPLAINT' AND status = 'OPEN'",
})
export class SupportCasesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_id!: string

  @ManyToOne('OrdersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_id', foreignKeyConstraintName: 'fk_support_cases_order' })
  order_relation?: import('./orders.entities').OrdersEntity | null

  @Column('text', { nullable: true })
  order_delivery_id!: string | null

  @ManyToOne('OrderDeliveriesEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_delivery_id', foreignKeyConstraintName: 'fk_support_cases_order_delivery' })
  order_delivery_relation?: import('./orders.entities').OrderDeliveriesEntity | null

  @Column('text')
  case_type!: string

  @Column('text', { nullable: true })
  reason_code!: string | null

  @Column('text')
  status!: string

  @Column('text')
  description!: string

  @Column('text', { nullable: true })
  image_url!: string | null

  @Column('text', { nullable: true })
  refund_bank_bin!: string | null

  @Column('text', { nullable: true })
  refund_account_no!: string | null

  @Column('text', { nullable: true })
  refund_account_name!: string | null

  @Column('text', { nullable: true })
  handled_by_user_id!: string | null

  @ManyToOne('UsersEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'handled_by_user_id', foreignKeyConstraintName: 'fk_support_cases_handled_by_user' })
  handled_by_user_relation?: import('./auth.entities').UsersEntity | null

  @Column('timestamptz', { transformer: isoInstant })
  created_at!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  resolved_at!: string | null

  @Column('text')
  case_code!: string

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  estimated_refund_amount!: number
}

@Entity('refunds')
@Unique('uq_refunds_1', ['refund_code'])
@Check('ck_refunds_1', 'amount > 0')
@Check('ck_refunds_2', "status IN ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED')")
@Index('uq_refunds_active_1', ['support_case_id'], {
  unique: true,
  where: "status IN ('PENDING','PROCESSING')",
})
export class RefundsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  support_case_id!: string

  @ManyToOne('SupportCasesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'support_case_id', foreignKeyConstraintName: 'fk_refunds_support_case' })
  support_case_relation?: SupportCasesEntity | null

  @Column('text')
  payment_id!: string

  @ManyToOne('PaymentsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'payment_id', foreignKeyConstraintName: 'fk_refunds_payment' })
  payment_relation?: import('./orders.entities').PaymentsEntity | null

  @Column('text')
  refund_code!: string

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  amount!: number

  @Column('text')
  bank_bin!: string

  @Column('text')
  account_no!: string

  @Column('text')
  account_name!: string

  @Column('text', { nullable: true })
  payos_payout_id!: string | null

  @Column('text')
  status!: string

  @Column('text', { nullable: true })
  failure_reason!: string | null

  @Column('text', { nullable: true })
  approved_by_user_id!: string | null

  @ManyToOne('UsersEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'approved_by_user_id', foreignKeyConstraintName: 'fk_refunds_approved_by_user' })
  approved_by_user_relation?: import('./auth.entities').UsersEntity | null

  @Column('timestamptz', { transformer: isoInstant })
  created_at!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  approved_at!: string | null

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  refunded_at!: string | null
}

@Entity('support_case_items')
@Unique('uq_support_case_items_1', ['support_case_id', 'order_item_id'])
@Check('ck_support_case_items_1', 'quantity > 0')
export class SupportCaseItemsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  support_case_id!: string

  @ManyToOne('SupportCasesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'support_case_id', foreignKeyConstraintName: 'fk_support_case_items_support_case' })
  support_case_relation?: SupportCasesEntity | null

  @Column('text')
  order_item_id!: string

  @ManyToOne('OrderItemsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_item_id', foreignKeyConstraintName: 'fk_support_case_items_order_item' })
  order_item_relation?: import('./orders.entities').OrderItemsEntity | null

  @Column('integer')
  quantity!: number
}

@Entity('notification_outbox')
@Check('ck_notification_outbox_1', 'retry_count >= 0')
@Check('ck_notification_outbox_status', "status IN ('PENDING','SENT','FAILED')")
export class NotificationOutboxEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  type!: string

  @Column('text')
  recipient_email!: string

  @Column('jsonb')
  payload!: unknown

  @Column('text', { default: 'PENDING' })
  status!: string

  @Column('integer', { default: 0 })
  retry_count!: number

  @Column('timestamptz', { default: () => 'now()', transformer: isoInstant })
  created_at!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  sent_at!: string | null
}

@Entity('consultations')
@Unique('uq_consultations_1', ['ticket_code'])
@Check('ck_consultations_1', "status IN ('OPEN', 'ANSWERED')")
export class ConsultationsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  user_id!: string

  @ManyToOne('UsersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_consultations_user' })
  user_relation?: import('./auth.entities').UsersEntity | null

  @Column('text')
  ticket_code!: string

  @Column('text')
  topic!: string

  @Column('text')
  question!: string

  @Column('text')
  status!: string

  @Column('text', { nullable: true })
  reply!: string | null

  @Column('timestamptz', { transformer: isoInstant })
  created_at!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  replied_at!: string | null
}
