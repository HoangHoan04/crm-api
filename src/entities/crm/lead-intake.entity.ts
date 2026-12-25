import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Bảng `web_forms` — Biểu mẫu web nhận tiềm năng, gắn sẵn nguồn và chiến dịch (NV-01, NV-02). */
@Entity('web_forms')
@Index('ux_web_forms_key', ['formKey'], { unique: true, where: '"isDeleted" = false' })
export class WebFormEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Khóa trong đường dẫn công khai' })
  @Column({ type: 'varchar', length: 50 })
  formKey: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'uuid' }) leadSourceId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) campaignId?: string;
  @ApiPropertyOptional({ description: 'Câu xin đồng ý nhận quảng cáo hiện cạnh ô chọn' })
  @Column({ type: 'text', nullable: true })
  consentText?: string;
  @ApiProperty({ description: 'Kênh được đồng ý khi khách tích ô', type: [String] })
  @Column({ type: 'varchar', array: true, default: '{}' })
  consentChannels: string[];
  @ApiProperty() @Column({ type: 'int', default: 0 }) submissionCount: number;
}

/** Bảng `lead_assignment_rules` — Quy tắc phân tiềm năng; xét theo thứ tự ưu tiên, dòng khớp đầu tiên. */
@Entity('lead_assignment_rules')
export class LeadAssignmentRuleEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'int', default: 100 }) priority: number;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) leadSourceId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) territoryId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) productId?: string;
  @ApiProperty({ enum: ['round_robin', 'least_busy'] })
  @Column({ type: 'varchar', length: 20, default: 'round_robin' })
  method: string;
  @ApiProperty({ type: [String] }) @Column({ type: 'uuid', array: true }) employeeIds: string[];
  @ApiPropertyOptional({ description: 'Người được giao gần nhất (xoay vòng)' })
  @Column({ type: 'uuid', nullable: true })
  lastEmployeeId?: string;
}

/** Bảng `lead_scoring_rules` — Điểm của từng dấu hiệu; doanh nghiệp tự chỉnh. */
@Entity('lead_scoring_rules')
@Index('ux_lead_scoring_rules_signal', ['signal'], { unique: true, where: '"isDeleted" = false' })
export class LeadScoringRuleEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 40 }) signal: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'int' }) points: number;
}

/** Bảng `customer_merge_requests` — Đề nghị gộp hồ sơ, có người duyệt và lưu nguyên hồ sơ gốc (QT-20). */
@Entity('customer_merge_requests')
@Index('ix_customer_merge_requests_status', ['status'])
export class CustomerMergeRequestEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Hồ sơ giữ lại' }) @Column({ type: 'uuid' }) targetCustomerId: string;
  @ApiProperty({ description: 'Hồ sơ bị gộp' }) @Column({ type: 'uuid' }) sourceCustomerId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 500 }) reason: string;
  @ApiProperty({ enum: ['pending', 'approved', 'rejected'] })
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) requestedByName: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  decidedByName?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) decidedAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  decisionNote?: string;
  @ApiPropertyOptional({ description: 'Bản chụp hai hồ sơ và liên hệ trước khi gộp' })
  @Column({ type: 'jsonb', nullable: true })
  snapshot?: Record<string, any>;
  @ApiPropertyOptional({ description: 'Số dòng đã chuyển theo bảng' })
  @Column({ type: 'jsonb', nullable: true })
  moved?: Record<string, number>;
}
