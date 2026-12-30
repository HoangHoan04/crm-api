import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';

// ===================== NV-15: Tổng đài =====================

/** Bảng `call_center_settings` — Một dòng cấu hình chung của tổng đài. */
@Entity('call_center_settings')
export class CallCenterSettingEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Số giây tính là nghe kịp (mức phục vụ)' })
  @Column({ type: 'int', default: 20 })
  answerThresholdSeconds: number;
  @ApiProperty({ description: 'Hạn lưu ghi âm, ngày (QT-87)' })
  @Column({ type: 'int', default: 180 })
  recordingRetentionDays: number;
  @ApiProperty({ description: 'Hạn gọi lại cuộc nhỡ, phút' })
  @Column({ type: 'int', default: 30 })
  callbackWithinMinutes: number;
  @ApiProperty({ description: 'Lời báo ghi âm phát đầu cuộc (QT-86)' })
  @Column({ type: 'varchar', length: 500 })
  recordingNotice: string;
}

/** Bảng `call_agents` — Máy lẻ của nhân viên và nhóm nhận cuộc khi người phụ trách bận. */
@Entity('call_agents')
@Index('ux_call_agents_employee', ['employeeId'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_call_agents_extension', ['extension'], { unique: true, where: '"isDeleted" = false' })
export class CallAgentEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) extension: string;
  @ApiProperty({ description: 'Nhóm nhận cuộc, VD CSKH, KINH_DOANH' })
  @Column({ type: 'varchar', length: 50, default: 'CSKH' })
  groupCode: string;
  @ApiProperty({ enum: ['available', 'busy', 'offline'] })
  @Column({ type: 'varchar', length: 20, default: 'offline' })
  presence: string;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
}

/** Bảng `calls` — Nhật ký cuộc gọi. */
@Entity('calls')
@Index('ux_calls_provider', ['providerCallId'], {
  unique: true,
  where: '"isDeleted" = false AND "providerCallId" IS NOT NULL',
})
@Index('ix_calls_phone', ['phoneNormalized', 'startedAt'])
@Index('ix_calls_customer', ['customerId', 'startedAt'])
@Index('ix_calls_agent', ['agentEmployeeId', 'startedAt'])
@Check(`"direction" IN ('inbound','outbound')`)
@Check(`"purpose" IN ('sales','service')`)
@Check(`"status" IN ('ringing','in_progress','completed','missed','no_answer','failed')`)
export class CallEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) direction: string;
  @ApiProperty({
    description: 'sales = bán hàng (giới hạn số lần, khung giờ); service = chăm sóc (QT-88)',
  })
  @Column({ type: 'varchar', length: 10, default: 'service' })
  purpose: string;
  @ApiPropertyOptional({ description: 'Mã cuộc của nhà cung cấp, chống trùng' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  providerCallId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 30 }) phone: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNormalized?: string;
  @ApiPropertyOptional({ description: 'customer | contact | lead; trống khi chưa gắn hồ sơ' })
  @Column({ type: 'varchar', length: 20, nullable: true })
  subjectType?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) subjectId?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  subjectName?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) customerId?: string;
  @ApiProperty({ description: 'Số hồ sơ khớp số gọi; trên 1 thì nhân viên phải chọn (QT-85)' })
  @Column({ type: 'int', default: 0 })
  matchCount: number;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) agentEmployeeId?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  extension?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) startedAt: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) answeredAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) endedAt?: Date;
  @ApiProperty() @Column({ type: 'int', default: 0 }) holdSeconds: number;
  @ApiProperty({ description: 'Thời gian ghi chú sau gọi, giây' })
  @Column({ type: 'int', default: 0 })
  wrapSeconds: number;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'ringing' }) status: string;
  @ApiPropertyOptional({
    enum: ['reached', 'no_answer', 'wrong_number', 'callback', 'refused'],
    description: 'gặp | không nghe | sai số | hẹn lại | từ chối',
  })
  @Column({ type: 'varchar', length: 20, nullable: true })
  outcome?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) note?: string;
  @ApiPropertyOptional({ description: 'Yêu cầu xong ngay trong cuộc này' })
  @Column({ type: 'boolean', nullable: true })
  resolvedFirstCall?: boolean;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) ticketId?: string;
  @ApiPropertyOptional({ description: 'Việc gọi lại sinh từ cuộc này' })
  @Column({ type: 'uuid', nullable: true })
  callbackActivityId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) callListItemId?: string;
  @ApiProperty({ description: 'Có bản ghi âm còn hạn lưu' })
  @Column({ type: 'boolean', default: false })
  hasRecording: boolean;
  @ApiPropertyOptional({ select: false } as any)
  @Column({ type: 'varchar', length: 1000, nullable: true, select: false })
  recordingUrl?: string;
  @ApiPropertyOptional()
  @Column({ type: 'timestamptz', nullable: true })
  recordingExpiresAt?: Date;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'agentEmployeeId' }) agent?: EmployeeEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}

/** Bảng `call_recording_logs` — Ai đã nghe ghi âm nào, lúc nào; chỉ ghi thêm (QT-87). */
@Entity('call_recording_logs')
@Index('ix_call_recording_logs_call', ['callId', 'createdDate'])
export class CallRecordingLogEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) callId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) listenerName: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) reason?: string;
}

/** Bảng `call_lists` — Danh sách gọi ra. */
@Entity('call_lists')
@Index('ux_call_lists_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class CallListEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ enum: ['sales', 'service'] })
  @Column({ type: 'varchar', length: 10, default: 'sales' })
  purpose: string;
  @ApiPropertyOptional({ description: 'Kịch bản nói chuyện' })
  @Column({ type: 'text', nullable: true })
  script?: string;
  @ApiProperty({ enum: ['open', 'closed'] })
  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) campaignId?: string;
}

/** Bảng `call_list_items` — Người cần gọi trong danh sách. */
@Entity('call_list_items')
@Index('ux_call_list_items', ['callListId', 'subjectType', 'subjectId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ix_call_list_items_assignee', ['assigneeEmployeeId', 'status'])
export class CallListItemEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) callListId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) subjectType: string;
  @ApiProperty() @Column({ type: 'uuid' }) subjectId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) displayName: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) phone: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) assigneeEmployeeId?: string;
  @ApiProperty({ enum: ['pending', 'done', 'blocked'] })
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 30, nullable: true })
  blockReason?: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) attempts: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  lastOutcome?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) nextAttemptAt?: Date;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'assigneeEmployeeId' })
  assignee?: EmployeeEntity;
}

/** Bảng `call_scores`: điểm chất lượng do AI chấm (K-13). Lời thoại bị xóa cùng hạn với ghi âm. */
@Entity('call_scores')
@Index('ux_call_scores_call', ['callId'], { unique: true })
export class CallScoreEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) callId: string;
  @ApiProperty({ description: 'done | error' })
  @Column({ type: 'varchar', length: 10 })
  status: string;
  @ApiProperty({ description: 'recording | pasted' })
  @Column({ type: 'varchar', length: 10 })
  source: string;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) score?: number | null;
  @ApiPropertyOptional() @Column({ type: 'jsonb', nullable: true }) criteria?:
    { name: string; weight: number; score: number | null; comment: string }[] | null;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) summary?: string | null;
  @ApiPropertyOptional() @Column({ type: 'jsonb', nullable: true }) advice?: string[] | null;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 10, nullable: true })
  sentiment?: string | null;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) transcript?: string | null;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) error?:
    string | null;
  @ApiProperty() @Column({ type: 'int', default: 1 }) attempts: number;
  @ManyToOne(() => CallEntity) @JoinColumn({ name: 'callId' }) call?: CallEntity;
}
