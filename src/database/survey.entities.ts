import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm'

@Entity('survey_results')
export class SurveyResultsEntity {
  @PrimaryColumn('text')
  customer_profile_id!: string

  @ManyToOne('CustomerProfilesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'customer_profile_id', foreignKeyConstraintName: 'fk_survey_results_customer_profile' })
  customer_profile_relation?: import('./account.entities').CustomerProfilesEntity | null

  @Column('jsonb')
  result!: import('../survey/types').TdeeCalculationResult
}
