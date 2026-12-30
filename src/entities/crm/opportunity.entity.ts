import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { LeadSourceEntity, ReasonCodeEntity } from './catalog.entity';
import { ContactEntity } from './contact.entity';
import { CustomerEntity } from './customer.entity';
import { SalesStageEntity } from './sales-stage.entity';

/**
 * Bảng `opportunities` — Cơ hội bán hàng.
 * QT-22: cơ hội mở phải có giá trị, ngày chốt và bước tiếp theo.
 * QT-23: đóng thắng/thua phải có ngày đóng; thua phải có lý do.
 */
@Entity('opportunities')
@Index('ux_opportunities_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_opportunities_owner_status_close', ['ownerEmployeeId', 'status', 'expectedCloseDate'])
@Check(`"amount" >= 0`)
@Check(`"probability" BETWEEN 0 AND 100`)
@Check(`"status" = 'open' OR "closedAt" IS NOT NULL`)
@Check(`"status" <> 'lost' OR "lostReasonId" IS NOT NULL`)
export class OpportunityEntity extends PrimaryBaseEntity {
  @ApiPropertyOptional({ description: 'Giá trị các trường tùy chỉnh khai ở Core' })
  @Column({ type: 'jsonb', nullable: true })
  customData?: Record<string, any> | null;

  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) contactId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) salesStageId: string;

  @ApiProperty({ description: 'new | upsell | renewal' })
  @Column({ type: 'varchar', length: 20, default: 'new' })
  opportunityType: string;

  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) amount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) probability: number;

  @ApiProperty({ description: 'commit | best_case | pipeline | omitted' })
  @Column({ type: 'varchar', length: 20, default: 'pipeline' })
  forecastCategory: string;

  @ApiProperty() @Column({ type: 'date' }) expectedCloseDate: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) closeDateChangeCount: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  nextStep?: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) nextStepDate?: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) leadSourceId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) campaignId?: string;

  @ApiProperty({ description: 'open | won | lost' })
  @Column({ type: 'varchar', length: 10, default: 'open' })
  status: string;

  @ApiPropertyOptional({ description: 'Đã nhắc vì lâu không có hoạt động (QT-26)' })
  @Column({ type: 'timestamptz', nullable: true })
  staleNotifiedAt?: Date;
  @ApiPropertyOptional({
    description: 'Thời điểm vào kho cơ hội chung; trống là không ở kho (QT-26)',
  })
  @Column({ type: 'timestamptz', nullable: true })
  pooledAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) closedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) lostReasonId?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  competitor?: string;

  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => ContactEntity, { nullable: true })
  @JoinColumn({ name: 'contactId' })
  contact?: ContactEntity;
  @ManyToOne(() => SalesStageEntity)
  @JoinColumn({ name: 'salesStageId' })
  salesStage?: SalesStageEntity;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
  @ManyToOne(() => LeadSourceEntity, { nullable: true })
  @JoinColumn({ name: 'leadSourceId' })
  leadSource?: LeadSourceEntity;
  @ManyToOne(() => ReasonCodeEntity, { nullable: true })
  @JoinColumn({ name: 'lostReasonId' })
  lostReason?: ReasonCodeEntity;
}

/** Bảng `opportunity_stage_logs` — Lịch sử đổi giai đoạn, chỉ ghi thêm. */
@Entity('opportunity_stage_logs')
@Index('ix_opportunity_stage_logs_opportunity', ['opportunityId', 'changedAt'])
export class OpportunityStageLogEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) opportunityId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) fromStageId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) toStageId: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) changedAt: Date;
  @ApiProperty() @Column({ type: 'uuid' }) changedBy: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) amount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) probability: number;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;

  @ManyToOne(() => OpportunityEntity)
  @JoinColumn({ name: 'opportunityId' })
  opportunity?: OpportunityEntity;
}
