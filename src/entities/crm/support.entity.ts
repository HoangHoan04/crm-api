import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { CatalogBaseEntity } from './catalog.entity';
import { ContactEntity } from './contact.entity';
import { CustomerEntity } from './customer.entity';
import { ProductEntity } from './product.entity';
import { SalesOrderEntity } from './sales-order.entity';

/** Khung giờ làm việc theo thứ: khóa "0".."6" (0 = Chủ nhật), mỗi thứ là danh sách ["08:00","12:00"]. */
export type WeeklyHours = Record<string, [string, string][]>;

/** Bảng `business_calendars` — Lịch làm việc để tính hạn SLA. */
@Entity('business_calendars')
@Index('ux_business_calendars_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class BusinessCalendarEntity extends CatalogBaseEntity {
  @ApiProperty()
  @Column({ type: 'varchar', length: 50, default: 'Asia/Ho_Chi_Minh' })
  timezone: string;
  @ApiProperty({ description: '{"1":[["08:00","12:00"],["13:00","17:00"]], ...}' })
  @Column({ type: 'jsonb' })
  weeklyHours: WeeklyHours;
  @OneToMany(() => BusinessHolidayEntity, h => h.calendar) holidays?: BusinessHolidayEntity[];
}

/** Bảng `business_holidays` — Ngày nghỉ của lịch làm việc. */
@Entity('business_holidays')
@Index('ux_business_holidays_day', ['businessCalendarId', 'holidayDate'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class BusinessHolidayEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) businessCalendarId: string;
  @ApiProperty() @Column({ type: 'date' }) holidayDate: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ManyToOne(() => BusinessCalendarEntity, c => c.holidays)
  @JoinColumn({ name: 'businessCalendarId' })
  calendar?: BusinessCalendarEntity;
}

/** Bảng `sla_policies` — Cam kết thời gian phản hồi và giải quyết theo mức ưu tiên. */
@Entity('sla_policies')
@Index('ux_sla_policies_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_sla_policies_priority_active', ['priority'], {
  unique: true,
  where: '"isDeleted" = false AND "isActive" = true',
})
@Check(`"priority" IN ('urgent','high','normal','low')`)
@Check(`"firstResponseMinutes" > 0`)
@Check(`"resolutionMinutes" >= "firstResponseMinutes"`)
@Check(`"warnAtPercent" > 0 AND "warnAtPercent" < 100`)
export class SlaPolicyEntity extends CatalogBaseEntity {
  @ApiProperty({ description: 'urgent | high | normal | low' })
  @Column({ type: 'varchar', length: 10 })
  priority: string;
  @ApiProperty({ description: 'Phút làm việc' })
  @Column({ type: 'int' })
  firstResponseMinutes: number;
  @ApiProperty({ description: 'Phút làm việc' }) @Column({ type: 'int' }) resolutionMinutes: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 80 })
  warnAtPercent: number;
  @ApiProperty() @Column({ type: 'uuid' }) businessCalendarId: string;
  @ManyToOne(() => BusinessCalendarEntity)
  @JoinColumn({ name: 'businessCalendarId' })
  calendar?: BusinessCalendarEntity;
}

export const TICKET_TYPES = [
  'question',
  'complaint',
  'technical',
  'warranty',
  'return',
  'data_request',
];
export const TICKET_CHANNELS = ['phone', 'email', 'chat', 'portal', 'visit'];
export const TICKET_PRIORITIES = ['urgent', 'high', 'normal', 'low'];
export const TICKET_STATUSES = ['new', 'in_progress', 'waiting_customer', 'resolved', 'closed'];

/**
 * Bảng `tickets` — Phiếu yêu cầu của khách.
 * Hạn phản hồi và hạn giải quyết tính theo phút làm việc của lịch; thời gian chờ khách được cộng thêm vào hạn (QT-45).
 */
@Entity('tickets')
@Index('ux_tickets_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_tickets_status_due', ['status', 'resolutionDueAt'])
@Index('ix_tickets_customer', ['customerId'])
@Index('ix_tickets_assignee', ['assigneeEmployeeId', 'status'])
@Check(`"ticketType" IN ('question','complaint','technical','warranty','return','data_request')`)
@Check(`"channel" IN ('phone','email','chat','portal','visit')`)
@Check(`"priority" IN ('urgent','high','normal','low')`)
@Check(`"status" IN ('new','in_progress','waiting_customer','resolved','closed')`)
@Check(`"csatScore" IS NULL OR "csatScore" BETWEEN 1 AND 5`)
@Check(`"status" NOT IN ('resolved','closed') OR "resolvedAt" IS NOT NULL`)
@Check(`"status" <> 'closed' OR "closedAt" IS NOT NULL`)
export class TicketEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) contactId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) salesOrderId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) productId?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 50, nullable: true }) serialNo?: string;
  @ApiPropertyOptional({ description: 'Phiếu cũ khi khách quay lại sau hạn mở lại (QT-48)' })
  @Column({ type: 'uuid', nullable: true })
  parentTicketId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) ticketType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) channel: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) priority: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) subject: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) description?: string;
  @ApiProperty() @Column({ type: 'uuid' }) slaPolicyId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) assigneeEmployeeId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'new' }) status: string;
  @ApiPropertyOptional({ description: 'Đang chờ khách việc gì (bắt buộc khi chờ)' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  waitingFor?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) firstResponseDueAt: Date;
  @ApiProperty() @Column({ type: 'timestamptz' }) resolutionDueAt: Date;
  @ApiProperty({ description: 'Tổng phút làm việc đã tạm dừng' })
  @Column({ type: 'int', default: 0 })
  pausedMinutes: number;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) firstRespondedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) resolvedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) closedAt?: Date;
  @ApiProperty() @Column({ type: 'int', default: 0 }) reopenCount: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  rootCause?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) resolution?: string;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) csatScore?: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  csatComment?: string;
  @ApiPropertyOptional({ description: 'Đã cảnh báo người xử lý (QT-47)' })
  @Column({ type: 'timestamptz', nullable: true })
  slaWarnedAt?: Date;
  @ApiPropertyOptional({ description: 'Đã báo quản lý quá hạn (QT-47)' })
  @Column({ type: 'timestamptz', nullable: true })
  slaBreachedAt?: Date;

  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => ContactEntity, { nullable: true })
  @JoinColumn({ name: 'contactId' })
  contact?: ContactEntity;
  @ManyToOne(() => SalesOrderEntity, { nullable: true })
  @JoinColumn({ name: 'salesOrderId' })
  salesOrder?: SalesOrderEntity;
  @ManyToOne(() => ProductEntity, { nullable: true })
  @JoinColumn({ name: 'productId' })
  product?: ProductEntity;
  @ManyToOne(() => SlaPolicyEntity)
  @JoinColumn({ name: 'slaPolicyId' })
  slaPolicy?: SlaPolicyEntity;
  @ManyToOne(() => EmployeeEntity, { nullable: true })
  @JoinColumn({ name: 'assigneeEmployeeId' })
  assignee?: EmployeeEntity;
}

/** Bảng `ticket_pauses` — Khoảng dừng đồng hồ SLA khi chờ khách (QT-45). */
@Entity('ticket_pauses')
@Index('ix_ticket_pauses_ticket', ['ticketId'])
@Index('ux_ticket_pauses_open', ['ticketId'], {
  unique: true,
  where: '"isDeleted" = false AND "resumedAt" IS NULL',
})
@Check(`"resumedAt" IS NULL OR "resumedAt" >= "pausedAt"`)
export class TicketPauseEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) ticketId: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) pausedAt: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) resumedAt?: Date;
  @ApiProperty() @Column({ type: 'varchar', length: 500 }) reason: string;
  @ApiProperty({ description: 'Phút làm việc của khoảng dừng' })
  @Column({ type: 'int', default: 0 })
  businessMinutes: number;
}

/**
 * Bảng `ticket_comments` — Trao đổi trên phiếu.
 * reply: gửi khách (tính phản hồi đầu tiên); internal: ghi chú nội bộ; auto: thư tự động (không tính, QT-46);
 * customer: khách viết vào; system: hệ thống ghi.
 */
@Entity('ticket_comments')
@Index('ix_ticket_comments_ticket', ['ticketId', 'createdDate'])
@Check(`"kind" IN ('reply','internal','auto','customer','system')`)
export class TicketCommentEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) ticketId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) kind: string;
  @ApiProperty() @Column({ type: 'text' }) body: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  authorName?: string;
}
