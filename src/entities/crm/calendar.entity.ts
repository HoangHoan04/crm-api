import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { EmployeeEntity } from '../auth/employee.entity';

/** Bảng `calendar_accounts`: lịch Google hoặc Outlook của một nhân viên (K-08). */
@Entity('calendar_accounts')
@Index('ux_calendar_accounts_employee', ['employeeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"provider" IN ('google','outlook')`)
export class CalendarAccountEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) provider: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255, default: '' }) email: string;
  @Column({ type: 'text', nullable: true }) credentials?: string | null;
  @ApiProperty({ description: 'Loại hoạt động đưa sang lịch' })
  @Column({ type: 'jsonb', default: () => `'["meeting", "visit", "call"]'` })
  activityTypes: string[];
  @ApiProperty({ description: 'connected | expired | leaving' })
  @Column({ type: 'varchar', length: 10, default: 'connected' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) lastError?:
    string | null;
  @ApiPropertyOptional({ description: 'Đã đọc thay đổi từ lịch đến lúc' })
  @Column({ type: 'timestamptz', nullable: true })
  lastPullAt?: Date | null;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) lastSyncAt?: Date | null;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
}

/** Bảng `calendar_events`: hoạt động nào đang nằm ở sự kiện nào trên lịch ngoài. */
@Entity('calendar_events')
@Index('ux_calendar_events_activity', ['accountId', 'activityId'], { unique: true })
@Index('ix_calendar_events_external', ['accountId', 'externalId'])
export class CalendarEventEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' }) accountId: string;
  @Column({ type: 'uuid' }) activityId: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) externalId?: string | null;
  /** Dấu của nội dung đã đưa sang lần cuối. */
  @Column({ type: 'varchar', length: 64, default: '' }) hash: string;
  @Column({ type: 'timestamptz', nullable: true }) startAt?: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) endAt?: Date | null;
  /** Nhân viên đã xóa sự kiện trên lịch của họ: không tạo lại. */
  @Column({ type: 'boolean', default: false }) removed: boolean;
}
