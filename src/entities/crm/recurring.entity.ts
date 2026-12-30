import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { EmployeeEntity } from '../auth/employee.entity';
import { CustomerEntity } from './customer.entity';
import { ProductEntity } from './product.entity';

export interface RecurringLine {
  productId: string;
  qty: number;
  /** Trống thì lấy theo bảng giá lúc lập đơn. */
  listPrice?: number;
  lineDiscountPercent?: number;
}

/** Bảng `recurring_orders`: đơn lặp lại theo lịch (K-15). */
@Entity('recurring_orders')
@Index('ux_recurring_orders_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_recurring_orders_customer', ['customerId'])
@Index('ix_recurring_orders_next', ['status', 'nextDate'])
@Check(`"intervalUnit" IN ('week','month')`)
@Check(`"intervalCount" BETWEEN 1 AND 24`)
@Check(`"status" IN ('active','paused','ended')`)
export class RecurringOrderEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) intervalUnit: string;
  @ApiProperty() @Column({ type: 'int' }) intervalCount: number;
  @ApiProperty({ description: 'Ngày giao đầu tiên' }) @Column({ type: 'date' }) startDate: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) endDate?: string | null;
  @ApiProperty({ description: 'Lập đơn trước ngày giao bao nhiêu ngày' })
  @Column({ type: 'int', default: 2 })
  leadDays: number;
  @ApiProperty({ description: 'Xác nhận đơn luôn, không chờ người xem' })
  @Column({ type: 'boolean', default: false })
  autoConfirm: boolean;
  @ApiProperty() @Column({ type: 'jsonb' }) lines: RecurringLine[];
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  orderDiscountPercent: number;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) paymentTermId?: string | null;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) shipToAddress?:
    string | null;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) note?: string | null;
  @ApiProperty() @Column({ type: 'varchar', length: 10, default: 'active' }) status: string;
  @ApiProperty({ description: 'Kỳ thứ mấy sẽ chạy tiếp, tính từ 0' })
  @Column({ type: 'int', default: 0 })
  nextIndex: number;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) nextDate?: string | null;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
}

/** Bảng `recurring_order_runs`: mỗi kỳ một dòng, để một kỳ không lập hai đơn. */
@Entity('recurring_order_runs')
@Index('ux_recurring_order_runs', ['recurringOrderId', 'dueDate'], { unique: true })
@Check(`"status" IN ('created','failed','skipped')`)
export class RecurringOrderRunEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) recurringOrderId: string;
  @ApiProperty() @Column({ type: 'date' }) dueDate: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) status: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) salesOrderId?: string | null;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?:
    string | null;
}

/** Bảng `purchase_forecasts`: ngày khách có thể mua lại từng mặt hàng (K-16). Tính lại mỗi đêm. */
@Entity('purchase_forecasts')
@Index('ux_purchase_forecasts', ['customerId', 'productId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ix_purchase_forecasts_next', ['nextDate'])
@Check(`"confidence" IN ('low','medium','high')`)
export class PurchaseForecastEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'int' }) purchases: number;
  @ApiProperty() @Column({ type: 'date' }) lastDate: string;
  @ApiProperty({ description: 'Nhịp mua (ngày), lấy trung vị' })
  @Column({ type: 'int' })
  intervalDays: number;
  @ApiProperty() @Column({ type: 'date' }) nextDate: string;
  @ApiProperty({ description: 'Số lượng thường mua' })
  @Column({ type: 'numeric', precision: 18, scale: 4 })
  usualQty: number;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) confidence: string;
  @ApiPropertyOptional({ description: 'Đã tạo việc gọi cho lần mua gần nhất là ngày này' })
  @Column({ type: 'date', nullable: true })
  taskedFor?: string | null;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}
