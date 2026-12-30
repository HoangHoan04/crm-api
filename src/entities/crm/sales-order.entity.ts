import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { AppliedPromotion } from './promotion.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { ContactEntity } from './contact.entity';
import { CustomerEntity } from './customer.entity';
import { ProductEntity } from './product.entity';
import { QuotationEntity } from './quotation.entity';
import { PaymentTermEntity } from './sales-catalog.entity';

/**
 * Bảng `sales_orders` — Đơn bán hàng. QT-06: trạng thái giao hàng và hóa đơn tách riêng.
 * QT-33: vượt hạn mức nợ thì tạm giữ (on_hold + holdReason).
 */
@Entity('sales_orders')
@Index('ux_sales_orders_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_sales_orders_customer_date', ['customerId', 'orderDate'])
@Index('ix_sales_orders_status', ['status'])
@Check(`"channel" IN ('direct','pos','marketplace','distributor_sellin')`)
@Check(`"status" IN ('draft','confirmed','in_progress','completed','on_hold','closed','cancelled')`)
@Check(`"holdReason" IS NULL OR "holdReason" IN ('credit_limit','overdue','price_floor','stock')`)
@Check(`"status" <> 'on_hold' OR "holdReason" IS NOT NULL`)
@Check(`"deliveryStatus" IN ('none','partial','full')`)
@Check(`"billingStatus" IN ('none','partial','full')`)
@Check(`"status" NOT IN ('closed','cancelled') OR "closeReason" IS NOT NULL`)
export class SalesOrderEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 30, default: 'direct' }) channel: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) contactId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) quotationId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) opportunityId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiProperty() @Column({ type: 'date' }) orderDate: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) expectedDeliveryDate?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  shipToAddress?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) paymentTermId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'draft' }) status: string;
  @ApiPropertyOptional({ description: 'Hợp đồng (NV-06)' })
  @Column({ type: 'uuid', nullable: true })
  contractId?: string;
  @ApiPropertyOptional({ description: 'Mã chiến dịch đi theo từ tiềm năng (QT-11)' })
  @Column({ type: 'uuid', nullable: true })
  campaignId?: string;
  @ApiPropertyOptional({ description: 'Chính sách hoa hồng tại ngày xác nhận (QT-55)' })
  @Column({ type: 'uuid', nullable: true })
  commissionPolicyId?: string;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 7, scale: 4, nullable: true })
  commissionRate?: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  holdReason?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  holdNote?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10, default: 'none' }) deliveryStatus: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10, default: 'none' }) billingStatus: string;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  grossAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  discountAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  netAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  taxAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  grandTotal: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  depositAmount: number;
  @ApiProperty({ description: 'Số điểm khách đổi (QT-52)' })
  @Column({ type: 'int', default: 0 })
  redeemPoints: number;
  @ApiProperty({ description: 'Tiền giảm do đổi điểm, trước thuế' })
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  redeemAmount: number;
  @ApiProperty({ description: 'Chiết khấu toàn đơn (%)' })
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  orderDiscountPercent: number;
  @ApiProperty({ description: 'Khuyến mại đã áp (K-04)' })
  @Column({ type: 'jsonb', default: [] })
  promotions: AppliedPromotion[];
  @ApiProperty({ description: 'Tiền giảm do khuyến mại, trước thuế' })
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  promotionAmount: number;
  @ApiProperty({ description: 'Mã giảm giá khách đưa' })
  @Column({ type: 'jsonb', default: [] })
  couponCodes: string[];
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) confirmedAt?: Date;
  @ApiPropertyOptional({ description: 'Lúc chuyển sang Kho vận; có thì số giao do Kho vận báo' })
  @Column({ type: 'timestamptz', nullable: true })
  wmsSentAt?: Date;
  @ApiPropertyOptional({ description: 'Số đơn ở Kho vận' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  wmsNo?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  closeReason?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) note?: string;

  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => ContactEntity, { nullable: true })
  @JoinColumn({ name: 'contactId' })
  contact?: ContactEntity;
  @ManyToOne(() => QuotationEntity, { nullable: true })
  @JoinColumn({ name: 'quotationId' })
  quotation?: QuotationEntity;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
  @ManyToOne(() => PaymentTermEntity, { nullable: true })
  @JoinColumn({ name: 'paymentTermId' })
  paymentTerm?: PaymentTermEntity;
  @OneToMany(() => SalesOrderLineEntity, l => l.salesOrder) lines?: SalesOrderLineEntity[];
}

/** Bảng `sales_order_lines` — QT-34: tổng giao không vượt số đặt cộng mức giao dư cho phép. */
@Entity('sales_order_lines')
@Index('ux_sales_order_lines_no', ['salesOrderId', 'lineNo'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"qty" > 0`)
@Check(`"deliveredQty" >= 0`)
@Check(`"deliveredQty" <= "qty" * (1 + "overDeliveryPercent" / 100)`)
@Check(`"billedQty" >= 0`)
export class SalesOrderLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) salesOrderId: string;
  @ApiProperty() @Column({ type: 'int' }) lineNo: number;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) description: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) uomCode: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 4 }) qty: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) listPrice: number;
  @ApiProperty({ description: 'Đơn giá thực sau mọi chiết khấu (QT-37)' })
  @Column({ type: 'numeric', precision: 18, scale: 2 })
  unitPrice: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  discountAmount: number;
  @ApiPropertyOptional({
    description: 'Chiết khấu dòng (%) người bán nhập; trống ở đơn lập trước bản v2',
  })
  @Column({ type: 'numeric', precision: 7, scale: 4, nullable: true })
  lineDiscountPercent?: number | null;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) netAmount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) taxRate: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) taxAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 4, default: 0 })
  deliveredQty: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 4, default: 0 })
  billedQty: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  overDeliveryPercent: number;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  unitCost?: number;
  @ApiPropertyOptional({ description: 'Tổng giá vốn phần đã giao, do Kho vận báo' })
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  issuedCost?: number;
  @ApiPropertyOptional({ description: 'Kho đang giữ cho dòng này' })
  @Column({ type: 'numeric', precision: 18, scale: 4, nullable: true })
  reservedQty?: number;
  @ApiPropertyOptional({ description: 'Kho còn thiếu' })
  @Column({ type: 'numeric', precision: 18, scale: 4, nullable: true })
  shortageQty?: number;

  @ManyToOne(() => SalesOrderEntity, o => o.lines)
  @JoinColumn({ name: 'salesOrderId' })
  salesOrder?: SalesOrderEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}
