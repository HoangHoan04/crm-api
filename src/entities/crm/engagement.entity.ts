import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';

// ===================== NV-08: Hoạt động và đi tuyến =====================

/** Bảng `activities` — Cuộc gọi, lịch hẹn, nhiệm vụ, email, viếng thăm. */
@Entity('activities')
@Index('ix_activities_owner_due', ['ownerEmployeeId', 'status', 'dueAt'])
@Index('ix_activities_customer', ['customerId'])
@Index('ix_activities_opportunity', ['opportunityId'])
export class ActivityEntity extends PrimaryBaseEntity {
  @ApiProperty({ enum: ['call', 'meeting', 'task', 'email', 'visit'] })
  @Column({ type: 'varchar', length: 20 })
  activityType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) subject: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) description?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) customerId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) leadId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) opportunityId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) dueAt?: Date;
  @ApiProperty({ enum: ['low', 'normal', 'high'] })
  @Column({ type: 'varchar', length: 10, default: 'normal' })
  priority: string;
  @ApiProperty({ enum: ['planned', 'done', 'cancelled'] })
  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) completedAt?: Date;
  @ApiPropertyOptional({ description: 'Bắt buộc khi hoàn thành (QT-43)' })
  @Column({ type: 'text', nullable: true })
  result?: string;
  @ApiPropertyOptional({ enum: ['inbound', 'outbound'] })
  @Column({ type: 'varchar', length: 10, nullable: true })
  callDirection?: string;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) durationMinutes?: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  location?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  participants?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  nextStep?: string;
  @ApiProperty({ description: 'manual | rfm | renewal | debt | visit | system' })
  @Column({ type: 'varchar', length: 20, default: 'manual' })
  source: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 30, nullable: true }) refType?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) refId?: string;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}

/** Bảng `routes` — Tuyến: danh sách điểm bán, thứ tự, ngày ghé trong tuần. */
@Entity('routes')
@Index('ux_routes_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class RouteEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ApiProperty({ description: 'Thứ trong tuần: 1 = thứ Hai … 7 = Chủ nhật', type: [Number] })
  @Column({ type: 'int', array: true, default: '{}' })
  weekdays: number[];
  @ApiProperty({ enum: ['weekly', 'biweekly'] })
  @Column({ type: 'varchar', length: 10, default: 'weekly' })
  frequency: string;
  @ApiPropertyOptional({ description: 'Tuần bắt đầu tính cho tuyến 2 tuần một lần' })
  @Column({ type: 'date', nullable: true })
  anchorDate?: string;
  @ApiProperty({ description: 'Bán kính check-in hợp lệ (m) (QT-41)' })
  @Column({ type: 'int', default: 200 })
  radiusMeters: number;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
  @OneToMany(() => RouteStopEntity, s => s.route) stops?: RouteStopEntity[];
}

/** Bảng `route_stops`. */
@Entity('route_stops')
@Index('ux_route_stops', ['routeId', 'customerId'], { unique: true, where: '"isDeleted" = false' })
export class RouteStopEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) routeId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'int' }) sequence: number;
  @ManyToOne(() => RouteEntity, r => r.stops) @JoinColumn({ name: 'routeId' }) route?: RouteEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}

/** Bảng `visits` — Lần ghé điểm bán: check-in, check-out, vị trí, ảnh, kết quả. */
@Entity('visits')
@Index('ix_visits_employee_date', ['employeeId', 'visitDate'])
@Index('ux_visits_client_ref', ['clientRef'], { unique: true, where: '"clientRef" IS NOT NULL' })
export class VisitEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) routeId?: string;
  @ApiProperty() @Column({ type: 'date' }) visitDate: string;
  @ApiProperty({ description: 'Có trong kế hoạch tuyến hôm đó' })
  @Column({ type: 'boolean', default: false })
  planned: boolean;
  @ApiProperty({ description: 'Giờ máy chủ nhận (QT-42)' })
  @Column({ type: 'timestamptz' })
  checkInAt: Date;
  @ApiProperty({ description: 'Giờ trên điện thoại (QT-42)' })
  @Column({ type: 'timestamptz' })
  checkInDeviceAt: Date;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  checkInLat?: number;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  checkInLng?: number;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) distanceMeters?: number;
  @ApiProperty({ description: 'Xa điểm bán quá bán kính → bất thường, không chặn (QT-41)' })
  @Column({ type: 'boolean', default: false })
  abnormal: boolean;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) checkOutAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) checkOutDeviceAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) note?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  competitorNote?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  stockNote?: string;
  @ApiProperty({ description: '[{ category, url }]' })
  @Column({ type: 'jsonb', default: () => `'[]'` })
  photos: { category: string; url: string }[];
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  clientRef?: string;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
}

/** Bảng `uploaded_files` — Tệp tải lên (ảnh viếng thăm…). */
@Entity('uploaded_files')
export class UploadedFileEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) originalName: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) mimeType: string;
  @ApiProperty() @Column({ type: 'int' }) size: number;
  @ApiProperty() @Column({ type: 'varchar', length: 500 }) storageKey: string;
  @ApiProperty() @Column({ type: 'varchar', length: 500 }) url: string;
}

// ===================== NV-10: Giữ chân và tích điểm =====================

/** Bảng `rfm_runs` — Mỗi lần chạy phân nhóm (hằng tháng). */
@Entity('rfm_runs')
export class RfmRunEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'date' }) asOfDate: string;
  @ApiProperty() @Column({ type: 'int' }) lookbackMonths: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) customerCount: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) tasksCreated: number;
  @ApiProperty() @Column({ type: 'jsonb', default: () => `'{}'` }) segmentCounts: Record<
    string,
    number
  >;
}

/** Bảng `customer_rfm` — Điểm R, F, M và nhóm của khách trong một lần chạy. */
@Entity('customer_rfm')
@Index('ux_customer_rfm', ['runId', 'customerId'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_customer_rfm_customer', ['customerId'])
export class CustomerRfmEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) runId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'int' }) recencyDays: number;
  @ApiProperty() @Column({ type: 'int' }) frequency: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) monetary: number;
  @ApiPropertyOptional({ description: 'Nhịp mua bình quân (ngày)' })
  @Column({ type: 'numeric', precision: 10, scale: 1, nullable: true })
  avgIntervalDays?: number;
  @ApiProperty() @Column({ type: 'smallint' }) r: number;
  @ApiProperty() @Column({ type: 'smallint' }) f: number;
  @ApiProperty() @Column({ type: 'smallint' }) m: number;
  @ApiProperty({ enum: ['best', 'new', 'at_risk', 'dormant', 'regular'] })
  @Column({ type: 'varchar', length: 20 })
  segment: string;
  @ApiProperty({ description: 'Ngừng mua lâu hơn 2 lần nhịp mua của chính khách' })
  @Column({ type: 'boolean', default: false })
  overdueRhythm: boolean;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}

/** Bảng `loyalty_programs` — Chương trình tích điểm. */
@Entity('loyalty_programs')
@Index('ux_loyalty_programs_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class LoyaltyProgramEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ description: 'Số tiền (trước thuế) cho 1 điểm' })
  @Column({ type: 'numeric', precision: 18, scale: 2 })
  amountPerPoint: number;
  @ApiProperty({ description: 'Giá trị 1 điểm khi đổi' })
  @Column({ type: 'numeric', precision: 18, scale: 2 })
  pointValue: number;
  @ApiProperty({ description: 'Hạn dùng điểm (tháng) (QT-51)' })
  @Column({ type: 'int', default: 12 })
  expiryMonths: number;
  @ApiProperty() @Column({ type: 'date' }) effectiveFrom: string;
  @ApiPropertyOptional({ description: 'Ngày cuối áp dụng; trống là còn chạy' })
  @Column({ type: 'date', nullable: true })
  effectiveTo?: string;
}

/** Bảng `loyalty_ledger` — Sổ điểm: tích (lô có hạn), đổi, hoàn, hết hạn, trừ khi trả hàng. */
@Entity('loyalty_ledger')
@Index('ix_loyalty_ledger_customer', ['customerId', 'expiresAt'])
@Index('ux_loyalty_ledger_earn_ref', ['refType', 'refId', 'entryType'], {
  unique: true,
  where: `"entryType" = 'earn' AND "reversedAt" IS NULL AND "isDeleted" = false`,
})
export class LoyaltyLedgerEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'uuid' }) programId: string;
  @ApiProperty({ enum: ['earn', 'redeem', 'refund', 'expire', 'reverse', 'adjust'] })
  @Column({ type: 'varchar', length: 20 })
  entryType: string;
  @ApiProperty() @Column({ type: 'int' }) points: number;
  @ApiProperty({ description: 'Điểm còn lại của lô tích' })
  @Column({ type: 'int', default: 0 })
  remainingPoints: number;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) expiresAt?: string;
  @ApiProperty({ description: 'Hệ số nhân theo hạng lúc tích' })
  @Column({ type: 'numeric', precision: 4, scale: 2, default: 1 })
  multiplier: number;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 30, nullable: true }) refType?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) refId?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;
  @ApiPropertyOptional({ description: 'Các lô đã dùng khi đổi, để hoàn đúng lô khi hủy' })
  @Column({ type: 'jsonb', nullable: true })
  lotsUsed?: { id: string; points: number }[];
  @ApiPropertyOptional({
    description: 'Thời điểm lô tích bị hủy (hủy phiếu thu, hủy hóa đơn quầy)',
  })
  @Column({ type: 'timestamptz', nullable: true })
  reversedAt?: Date;
}
