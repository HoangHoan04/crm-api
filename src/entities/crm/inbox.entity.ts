import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';

export const INBOX_TYPES = ['facebook', 'zalo', 'web'];

export interface InboxChannelConfig {
  /** Facebook: nhận khách điền biểu mẫu quảng cáo thành tiềm năng (K-10). */
  leadSourceId?: string | null;
  campaignId?: string | null;
  /** Chiến dịch riêng cho từng biểu mẫu quảng cáo. */
  leadForms?: { formId: string; campaignId: string }[];
  /** Chat website (K-19). */
  greeting?: string;
  color?: string;
  askPhone?: boolean;
}

/** Bảng `inbox_channels`: trang Facebook, Zalo OA, ô chat website nối vào hộp thư chung (K-05, K-19). */
@Entity('inbox_channels')
@Index('ux_inbox_channels_external', ['channelType', 'externalId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"channelType" IN ('facebook','zalo','web')`)
export class InboxChannelEntity extends PrimaryBaseEntity {
  @ApiProperty({ enum: INBOX_TYPES }) @Column({ type: 'varchar', length: 20 }) channelType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ description: 'Mã trang, mã OA, hoặc khóa công khai của ô chat' })
  @Column({ type: 'varchar', length: 100 })
  externalId: string;
  @Exclude() @Column({ type: 'text', nullable: true }) credentials?: string | null;
  @ApiProperty({ description: 'expired: phải nối lại' })
  @Column({ type: 'varchar', length: 20, default: 'connected' })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError?: string | null;
  @ApiProperty() @Column({ type: 'jsonb', default: {} }) config: InboxChannelConfig;
  @ApiProperty({ type: [String], description: 'Người nhận hội thoại mới, chia xoay vòng' })
  @Column({ type: 'uuid', array: true, default: '{}' })
  employeeIds: string[];
  @Column({ type: 'uuid', nullable: true }) lastEmployeeId?: string | null;
}

/** Bảng `inbox_conversations`: một khách trên một kênh là một hội thoại. */
@Entity('inbox_conversations')
@Index('ux_inbox_conversations_user', ['channelId', 'externalUserId'], { unique: true })
@Index('ix_inbox_conversations_last', ['status', 'lastMessageAt'])
@Index('ix_inbox_conversations_customer', ['customerId'])
@Check(`"status" IN ('open','closed')`)
export class InboxConversationEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) channelId: string;
  @Exclude() @Column({ type: 'varchar', length: 100 }) externalUserId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) displayName: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 1000, nullable: true })
  avatarUrl?: string | null;
  @ApiPropertyOptional({ description: 'Số điện thoại khách để lại trong hội thoại' })
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone?: string | null;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) customerId?: string | null;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) leadId?: string | null;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) assigneeEmployeeId?:
    string | null;
  @ApiProperty() @Column({ type: 'varchar', length: 10, default: 'open' }) status: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) lastMessageAt: Date;
  @ApiPropertyOptional({
    description: 'Tin gần nhất của khách, dùng tính hạn trả lời của Facebook',
  })
  @Column({ type: 'timestamptz', nullable: true })
  lastInboundAt?: Date | null;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 300, nullable: true })
  lastMessageText?: string | null;
  @ApiProperty({ description: 'Tin của khách chưa có người trả lời hoặc đọc' })
  @Column({ type: 'int', default: 0 })
  unreadCount: number;
  @ManyToOne(() => InboxChannelEntity)
  @JoinColumn({ name: 'channelId' })
  channel?: InboxChannelEntity;
  @ManyToOne(() => CustomerEntity, { nullable: true })
  @JoinColumn({ name: 'customerId' })
  customer?: CustomerEntity;
}

export interface InboxAttachment {
  type: string;
  url?: string;
  name?: string;
}

/** Bảng `inbox_messages`. */
@Entity('inbox_messages')
@Index('ux_inbox_messages_external', ['conversationId', 'externalId'], {
  unique: true,
  where: '"externalId" IS NOT NULL',
})
@Index('ix_inbox_messages_time', ['conversationId', 'sentAt'])
@Check(`"direction" IN ('in','out','note')`)
export class InboxMessageEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) conversationId: string;
  @ApiProperty({ description: 'note là ghi chú nội bộ, khách không thấy' })
  @Column({ type: 'varchar', length: 10 })
  direction: string;
  @ApiProperty() @Column({ type: 'text', default: '' }) text: string;
  @ApiProperty() @Column({ type: 'jsonb', default: [] }) attachments: InboxAttachment[];
  @Exclude() @Column({ type: 'varchar', length: 255, nullable: true }) externalId?: string | null;
  @ApiProperty({ enum: ['received', 'sending', 'sent', 'failed'] })
  @Column({ type: 'varchar', length: 10 })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  error?: string | null;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) senderUserId?: string | null;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  senderName?: string | null;
  @ApiProperty() @Column({ type: 'timestamptz' }) sentAt: Date;
}

/** Bảng `channel_events`: sự kiện nhận từ Facebook, Zalo; lưu trước, xử lý sau để trả lời kịp hạn của họ. */
@Entity('channel_events')
@Index('ux_channel_events_key', ['dedupKey'], { unique: true })
@Index('ix_channel_events_pending', ['nextAttemptAt'], { where: '"processedAt" IS NULL' })
export class ChannelEventEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 20 }) channelType: string;
  @Column({ type: 'varchar', length: 300 }) dedupKey: string;
  @Column({ type: 'jsonb' }) payload: Record<string, any>;
  @Column({ type: 'int', default: 0 }) attempts: number;
  @Column({ type: 'timestamptz' }) nextAttemptAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) processedAt?: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) error?: string | null;
}
