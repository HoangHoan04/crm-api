import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';

/**
 * CRM-07: dữ liệu cá nhân và gửi tin.
 * Chủ thể dữ liệu (subject) là một khách hàng, người liên hệ hoặc tiềm năng.
 */

/** Bảng `consents` — Sự đồng ý theo kênh và mục đích (QT-09, QT-59). Mỗi cặp kênh–mục đích của một người là một dòng. */
@Entity('consents')
@Index('ux_consents_subject', ['subjectType', 'subjectId', 'channel', 'purpose'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class ConsentEntity extends PrimaryBaseEntity {
  @ApiProperty({ enum: ['customer', 'contact', 'lead'] })
  @Column({ type: 'varchar', length: 20 })
  subjectType: string;
  @ApiProperty() @Column({ type: 'uuid' }) subjectId: string;
  @ApiProperty({ enum: ['sms', 'call', 'email', 'zalo'] })
  @Column({ type: 'varchar', length: 20 })
  channel: string;
  @ApiProperty({ description: 'marketing = quảng cáo; service = phục vụ giao dịch (QT-59)' })
  @Column({ type: 'varchar', length: 20 })
  purpose: string;
  @ApiProperty({ enum: ['granted', 'revoked'] })
  @Column({ type: 'varchar', length: 20 })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) grantedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) revokedAt?: Date;
  @ApiProperty({ description: 'web_form | phone | paper | in_store | app | email_reply | import' })
  @Column({ type: 'varchar', length: 30 })
  source: string;
  @ApiPropertyOptional({ description: 'Nội dung người đó đã đồng ý' })
  @Column({ type: 'text', nullable: true })
  consentText?: string;
  @ApiPropertyOptional({ description: 'Bằng chứng: số phiếu, mã cuộc gọi, ảnh chụp…' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  evidence?: string;
  @OneToMany(() => ConsentEventEntity, e => e.consent) events?: ConsentEventEntity[];
}

/** Bảng `consent_events` — Nhật ký đồng ý/rút đồng ý, chỉ ghi thêm, dùng để chứng minh. */
@Entity('consent_events')
@Index('ix_consent_events_consent', ['consentId', 'occurredAt'])
export class ConsentEventEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) consentId: string;
  @ApiProperty({ enum: ['grant', 'revoke'] })
  @Column({ type: 'varchar', length: 20 })
  action: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) occurredAt: Date;
  @ApiProperty() @Column({ type: 'varchar', length: 30 }) source: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) consentText?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  evidence?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  actorName?: string;
  @ManyToOne(() => ConsentEntity, c => c.events)
  @JoinColumn({ name: 'consentId' })
  consent?: ConsentEntity;
}

/** Bảng `do_not_contact` — Danh sách không quảng cáo (danh sách quốc gia hoặc khách tự yêu cầu). */
@Entity('do_not_contact')
@Index('ux_do_not_contact', ['channel', 'address'], { unique: true, where: '"isDeleted" = false' })
export class DoNotContactEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'sms | call | email | all' })
  @Column({ type: 'varchar', length: 20 })
  channel: string;
  @ApiProperty({ description: 'Số điện thoại đã chuẩn hóa hoặc email chữ thường' })
  @Column({ type: 'varchar', length: 255 })
  address: string;
  @ApiProperty({ description: 'national_registry | customer_request | internal' })
  @Column({ type: 'varchar', length: 30 })
  source: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;
}

/** Bảng `sending_rules` — Giới hạn gửi theo kênh, có ngày hiệu lực (QT-61). */
@Entity('sending_rules')
@Index('ux_sending_rules_from', ['channel', 'effectiveFrom'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class SendingRuleEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) channel: string;
  @ApiProperty() @Column({ type: 'int' }) maxPer24h: number;
  @ApiPropertyOptional({ example: '07:00' })
  @Column({ type: 'varchar', length: 5, nullable: true })
  allowedFrom?: string;
  @ApiPropertyOptional({ example: '22:00' })
  @Column({ type: 'varchar', length: 5, nullable: true })
  allowedTo?: string;
  @ApiProperty() @Column({ type: 'date' }) effectiveFrom: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) effectiveTo?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  legalBasis?: string;
}

/** Bảng `campaigns` — Chiến dịch gửi tin. */
@Entity('campaigns')
@Index('ux_campaigns_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class CampaignEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) channel: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'marketing' }) purpose: string;
  @ApiProperty() @Column({ type: 'text' }) messageBody: string;
  @ApiProperty({ enum: ['draft', 'running', 'completed', 'cancelled'] })
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) startDate?: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) endDate?: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 }) budget: number;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiPropertyOptional({ description: 'Mục tiêu chiến dịch (NV-01)' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  objective?: string;
  @ApiProperty({ description: 'Chi phí thực tế' })
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  actualCost: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  approvedByName?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
}

/** Bảng `campaign_members` — Người nhận của chiến dịch. */
@Entity('campaign_members')
@Index('ux_campaign_members', ['campaignId', 'subjectType', 'subjectId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class CampaignMemberEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) campaignId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) subjectType: string;
  @ApiProperty() @Column({ type: 'uuid' }) subjectId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) displayName: string;
  @ApiProperty({ enum: ['pending', 'sent', 'blocked', 'opted_out'] })
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 30, nullable: true })
  blockReason?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) sentAt?: Date;
}

/** Bảng `message_logs` — Mọi tin đã gửi hoặc bị chặn; dùng để đếm giới hạn 24 giờ (QT-60, QT-90). */
@Entity('message_logs')
@Index('ix_message_logs_address', ['channel', 'address', 'sentAt'])
@Index('ix_message_logs_subject', ['subjectType', 'subjectId'])
export class MessageLogEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) channel: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) purpose: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) subjectType: string;
  @ApiProperty() @Column({ type: 'uuid' }) subjectId: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) address?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) campaignId?: string;
  @ApiProperty() @Column({ type: 'text' }) body: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) sentAt: Date;
  @ApiProperty({ enum: ['sent', 'blocked', 'failed'] })
  @Column({ type: 'varchar', length: 20 })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 30, nullable: true })
  blockReason?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  providerMessageId?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) subject?: string;
  @ApiPropertyOptional({ description: 'Lần đầu khách bấm đường dẫn trong tin' })
  @Column({ type: 'timestamptz', nullable: true })
  clickedAt?: Date;
  @ApiPropertyOptional({ description: 'Lượt đi trong kịch bản tiếp thị (NV-16)' })
  @Column({ type: 'uuid', nullable: true })
  enrollmentId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) abTestId?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 1, nullable: true }) variant?: string;
}

/** Bảng `data_subject_requests` — Yêu cầu của chủ thể dữ liệu, có hạn xử lý (Nghị định 356/2025, Điều 5). */
@Entity('data_subject_requests')
@Index('ux_dsr_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_dsr_status_due', ['status', 'dueAt'])
export class DataSubjectRequestEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) subjectType: string;
  @ApiProperty() @Column({ type: 'uuid' }) subjectId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) subjectName: string;
  @ApiProperty({ enum: ['withdraw', 'restrict', 'object', 'access', 'correct', 'copy', 'delete'] })
  @Column({ type: 'varchar', length: 20 })
  requestType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 30 }) channel: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) detail?: string;
  @ApiProperty({ description: 'Có bên xử lý hoặc bên thứ ba tham gia → hạn dài hơn' })
  @Column({ type: 'boolean', default: false })
  involvesProcessor: boolean;
  @ApiProperty() @Column({ type: 'timestamptz' }) receivedAt: Date;
  @ApiProperty({ description: 'Hạn phản hồi: 2 ngày làm việc' })
  @Column({ type: 'timestamptz' })
  ackDueAt: Date;
  @ApiProperty() @Column({ type: 'timestamptz' }) dueAt: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) extendedDueAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  extensionReason?: string;
  @ApiProperty({ enum: ['new', 'acknowledged', 'completed', 'rejected'] })
  @Column({ type: 'varchar', length: 20, default: 'new' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) acknowledgedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) completedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) resultNote?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) handlerEmployeeId?: string;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'handlerEmployeeId' })
  handler?: EmployeeEntity;
}
