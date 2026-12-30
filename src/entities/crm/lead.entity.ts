import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { LeadSourceEntity, ReasonCodeEntity } from './catalog.entity';

/**
 * Bảng `leads` — Tiềm năng.
 * QT-14: loại phải có lý do, nuôi dưỡng phải có ngày hẹn. QT-13: đã chuyển đổi thì khóa.
 */
@Entity('leads')
@Index('ux_leads_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_leads_phone_normalized', ['phoneNormalized'])
@Index('ix_leads_email', ['email'])
@Index('ix_leads_status_owner', ['status', 'ownerEmployeeId'])
@Check(`"status" <> 'disqualified' OR "disqualifyReasonId" IS NOT NULL`)
@Check(`"status" <> 'nurturing' OR "nurtureUntil" IS NOT NULL`)
@Check(
  `"status" <> 'converted' OR ("convertedAt" IS NOT NULL AND "convertedCustomerId" IS NOT NULL)`,
)
export class LeadEntity extends PrimaryBaseEntity {
  @ApiPropertyOptional({ description: 'Giá trị các trường tùy chỉnh khai ở Core' })
  @Column({ type: 'jsonb', nullable: true })
  customData?: Record<string, any> | null;

  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) fullName: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  companyName?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 50, nullable: true }) taxCode?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  jobTitle?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 20, nullable: true }) phone?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNormalized?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) email?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) need?: string;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  expectedAmount?: number;

  @ApiProperty() @Column({ type: 'uuid' }) leadSourceId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) campaignId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) ownerEmployeeId?: string;

  @ApiPropertyOptional({ description: 'Khu vực, dùng để phân người' })
  @Column({ type: 'uuid', nullable: true })
  territoryId?: string;
  @ApiPropertyOptional({ description: 'Sản phẩm quan tâm' })
  @Column({ type: 'uuid', nullable: true })
  productId?: string;
  @ApiPropertyOptional({ description: 'Khách cũ trùng thông tin (QT-12, QT-17)' })
  @Column({ type: 'uuid', nullable: true })
  matchedCustomerId?: string;

  @ApiProperty() @Column({ type: 'int', default: 0 }) score: number;
  @ApiProperty({ description: 'Các dấu hiệu chấm điểm đang có', type: [String] })
  @Column({ type: 'varchar', array: true, default: '{}' })
  signals: string[];
  @ApiProperty({ description: 'Điểm cộng trừ thêm (kịch bản tiếp thị, chấm tay)' })
  @Column({ type: 'int', default: 0 })
  bonusScore: number;
  @ApiPropertyOptional({ description: 'Đánh giá BANT: budget, authority, need, timeline' })
  @Column({ type: 'jsonb', nullable: true })
  bant?: { budget?: string; authority?: string; need?: string; timeline?: string };

  @ApiPropertyOptional({ description: 'hot | warm | cold' })
  @Column({ type: 'varchar', length: 10, nullable: true })
  rating?: string;

  @ApiProperty({
    description: 'new | contacted | qualified | nurturing | disqualified | converted',
  })
  @Column({ type: 'varchar', length: 20, default: 'new' })
  status: string;

  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) disqualifyReasonId?: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) nurtureUntil?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) firstContactDueAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) firstContactedAt?: Date;
  @ApiPropertyOptional({ description: 'Đã báo quản lý vì quá hạn liên hệ (QT-15)' })
  @Column({ type: 'timestamptz', nullable: true })
  overdueNotifiedAt?: Date;
  @ApiProperty({ description: 'Số lần bị thu hồi do quá hạn' })
  @Column({ type: 'int', default: 0 })
  recallCount: number;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) convertedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) convertedCustomerId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) convertedContactId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) convertedOpportunityId?: string;

  @ManyToOne(() => LeadSourceEntity)
  @JoinColumn({ name: 'leadSourceId' })
  leadSource?: LeadSourceEntity;

  @ManyToOne(() => EmployeeEntity, { nullable: true })
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;

  @ManyToOne(() => ReasonCodeEntity, { nullable: true })
  @JoinColumn({ name: 'disqualifyReasonId' })
  disqualifyReason?: ReasonCodeEntity;
}
