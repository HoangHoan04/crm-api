import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { CatalogBaseEntity } from './catalog.entity';
import { CustomerEntity } from './customer.entity';
import { AppliedPromotion } from './promotion.entity';
import { PriceListEntity } from './price-list.entity';
import { ProductEntity } from './product.entity';

const money = { type: 'numeric', precision: 18, scale: 2, default: 0 } as const;
const qty = { type: 'numeric', precision: 18, scale: 3 } as const;

// ===================== Bán tại quầy (NV-12) =====================

/** Bảng `pos_profiles` — Quầy bán. */
@Entity('pos_profiles')
@Index('ux_pos_profiles_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class PosProfileEntity extends CatalogBaseEntity {
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 50, nullable: true })
  warehouseCode?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) priceListId?: string;
  @ApiProperty({ description: 'Chênh lệch tiền mặt cho phép khi đóng ca (QT-67)' })
  @Column(money)
  cashVarianceLimit: number;
  @ApiProperty({ description: 'Khách lẻ dùng khi không nhập khách' })
  @Column({ type: 'uuid' })
  walkInCustomerId: string;
  @ManyToOne(() => PriceListEntity)
  @JoinColumn({ name: 'priceListId' })
  priceList?: PriceListEntity;
  @ManyToOne(() => CustomerEntity)
  @JoinColumn({ name: 'walkInCustomerId' })
  walkInCustomer?: CustomerEntity;
}

/** Bảng `pos_shifts` — Ca bán. Một quầy và một thu ngân chỉ có một ca đang mở (QT-64). */
@Entity('pos_shifts')
@Index('ux_pos_shifts_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_pos_shifts_open_profile', ['posProfileId'], {
  unique: true,
  where: `"isDeleted" = false AND status = 'open'`,
})
@Index('ux_pos_shifts_open_cashier', ['cashierEmployeeId'], {
  unique: true,
  where: `"isDeleted" = false AND status = 'open'`,
})
export class PosShiftEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'uuid' }) posProfileId: string;
  @ApiProperty() @Column({ type: 'uuid' }) cashierEmployeeId: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) openedAt: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) closedAt?: Date;
  @ApiProperty({ enum: ['open', 'closed', 'approved'] })
  @Column({ type: 'varchar', length: 20 })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  varianceReason?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) approvedBy?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  approvedByName?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date;
  @ManyToOne(() => PosProfileEntity)
  @JoinColumn({ name: 'posProfileId' })
  posProfile?: PosProfileEntity;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'cashierEmployeeId' })
  cashier?: EmployeeEntity;
  @OneToMany(() => PosShiftPaymentEntity, p => p.shift) payments?: PosShiftPaymentEntity[];
}

/** Bảng `pos_shift_payments` — Tiền theo hình thức trong ca. */
@Entity('pos_shift_payments')
@Index('ux_pos_shift_payments', ['shiftId', 'method'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class PosShiftPaymentEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) shiftId: string;
  @ApiProperty({ enum: ['cash', 'card', 'qr', 'transfer'] })
  @Column({ type: 'varchar', length: 20 })
  method: string;
  @ApiProperty() @Column(money) openingAmount: number;
  @ApiPropertyOptional()
  @Column({ ...money, nullable: true, default: null })
  expectedAmount?: number;
  @ApiPropertyOptional()
  @Column({ ...money, nullable: true, default: null })
  countedAmount?: number;
  @ApiPropertyOptional()
  @Column({ ...money, nullable: true, default: null })
  differenceAmount?: number;
  @ManyToOne(() => PosShiftEntity, s => s.payments)
  @JoinColumn({ name: 'shiftId' })
  shift?: PosShiftEntity;
}

/** Bảng `pos_cash_moves` — Nộp/rút tiền mặt trong ca. */
@Entity('pos_cash_moves')
export class PosCashMoveEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) shiftId: string;
  @ApiProperty({ enum: ['in', 'out'] }) @Column({ type: 'varchar', length: 10 }) direction: string;
  @ApiProperty() @Column(money) amount: number;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) reason: string;
}

export interface PosPayment {
  method: string;
  amount: number;
}

/** Bảng `pos_sales` — Hóa đơn bán tại quầy; trả hàng là một hóa đơn âm tham chiếu hóa đơn gốc. */
@Entity('pos_sales')
@Index('ux_pos_sales_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_pos_sales_client_ref', ['clientRef'], { unique: true, where: '"clientRef" IS NOT NULL' })
@Index('ix_pos_sales_shift', ['shiftId'])
export class PosSaleEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'uuid' }) shiftId: string;
  @ApiProperty() @Column({ type: 'uuid' }) posProfileId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional({ description: 'Số điện thoại tích điểm; khách được quyền không cho' })
  @Column({ type: 'varchar', length: 20, nullable: true })
  customerPhone?: string;
  @ApiProperty({ enum: ['sale', 'return'] })
  @Column({ type: 'varchar', length: 10 })
  saleType: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) returnOfId?: string;
  @ApiProperty() @Column(money) subtotal: number;
  @ApiProperty() @Column(money) discountAmount: number;
  @ApiProperty({ description: 'Khuyến mại đã áp (K-04)' })
  @Column({ type: 'jsonb', default: [] })
  promotions: AppliedPromotion[];
  @ApiProperty({ description: 'Tiền giảm do khuyến mại, trước thuế' })
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  promotionAmount: number;
  @ApiProperty() @Column(money) vatAmount: number;
  @ApiProperty() @Column(money) grandTotal: number;
  @ApiProperty() @Column({ type: 'jsonb' }) payments: PosPayment[];
  @ApiProperty() @Column(money) changeAmount: number;
  @ApiProperty({ enum: ['completed', 'cancelled'] })
  @Column({ type: 'varchar', length: 20 })
  status: string;
  @ApiPropertyOptional({ description: 'Mã do máy quầy sinh khi bán lúc mất mạng (QT-70)' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  clientRef?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) soldAt: Date;
  @ManyToOne(() => PosShiftEntity) @JoinColumn({ name: 'shiftId' }) shift?: PosShiftEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @OneToMany(() => PosSaleLineEntity, l => l.sale) lines?: PosSaleLineEntity[];
}

/** Bảng `pos_sale_lines`. */
@Entity('pos_sale_lines')
@Check('ck_pos_sale_lines_returned', '"returnedQty" >= 0 AND "returnedQty" <= ABS("qty")')
export class PosSaleLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) saleId: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) returnOfLineId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) description: string;
  @ApiProperty() @Column(qty) qty: number;
  @ApiProperty() @Column(money) unitPrice: number;
  @ApiProperty({ description: 'Giảm giá tay trên dòng (QT-68)' })
  @Column(money)
  discountAmount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 }) vatRate: number;
  @ApiProperty() @Column(money) vatAmount: number;
  @ApiProperty() @Column(money) lineTotal: number;
  @ApiProperty() @Column({ ...qty, default: 0 }) returnedQty: number;
  @ManyToOne(() => PosSaleEntity, s => s.lines)
  @JoinColumn({ name: 'saleId' })
  sale?: PosSaleEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

// ===================== Sàn thương mại điện tử (NV-13) =====================

/** Bảng `marketplace_shops` — Gian hàng trên sàn. */
@Entity('marketplace_shops')
@Index('ux_marketplace_shops', ['platform', 'shopCode'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class MarketplaceShopEntity extends PrimaryBaseEntity {
  @ApiProperty({ enum: ['shopee', 'lazada', 'tiktok', 'tiki'] })
  @Column({ type: 'varchar', length: 20 })
  platform: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) shopCode: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ description: 'Khách chung cho đơn của gian hàng (QT-77)' })
  @Column({ type: 'uuid' })
  defaultCustomerId: string;
  @ApiProperty({ description: '% tồn đẩy lên sàn, phần còn lại để dự phòng' })
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 100 })
  stockSyncPercent: number;
  @ApiProperty({ description: 'Tồn ≤ ngưỡng thì đẩy 0 (QT-75)' })
  @Column({ ...qty, default: 0 })
  stockThreshold: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 50, nullable: true })
  warehouseCode?: string;
  @ApiProperty({ description: 'Số ngày sau giao thành công mà sàn phải trả tiền (QT-76)' })
  @Column({ type: 'int', default: 14 })
  settlementDays: number;
  @ManyToOne(() => CustomerEntity)
  @JoinColumn({ name: 'defaultCustomerId' })
  defaultCustomer?: CustomerEntity;
}

/** Bảng `marketplace_connections` — Kết nối API của gian hàng. Mã truy cập lưu dạng đã mã hóa, không trả ra ngoài. */
@Entity('marketplace_connections')
@Index('ux_marketplace_connections_shop', ['shopId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class MarketplaceConnectionEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) shopId: string;
  @Exclude() @Column({ type: 'text' }) credentials: string;
  @ApiPropertyOptional({ description: 'Mã gian hàng ở phía sàn' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  externalShopId?: string;
  @ApiProperty({ description: 'expired: phải cấp quyền lại' })
  @Column({ type: 'varchar', length: 20, default: 'connected' })
  status: string;
  @ApiProperty() @Column({ type: 'boolean', default: true }) autoPull: boolean;
  @ApiProperty({ description: 'Tự đẩy tồn lấy từ Kho vận lên sàn' })
  @Column({ type: 'boolean', default: false })
  autoPushStock: boolean;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) lastStockPushAt?: Date;
  @ApiPropertyOptional({ description: 'Đã kéo đủ đơn thay đổi tới mốc này' })
  @Column({ type: 'timestamptz', nullable: true })
  pulledUntil?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) lastPullAt?: Date;
  @ApiProperty({ description: 'Tự lấy bảng sàn trả tiền mỗi ngày' })
  @Column({ type: 'boolean', default: true })
  autoSettle: boolean;
  @ApiPropertyOptional()
  @Column({ type: 'timestamptz', nullable: true })
  lastSettleAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  settleError?: string | null;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError?: string | null;
}

/** Bảng `marketplace_item_maps` — Ghép mã hàng của sàn với mã nội bộ. */
@Entity('marketplace_item_maps')
@Index('ux_marketplace_item_maps', ['shopId', 'platformSku'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class MarketplaceItemMapEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) shopId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) platformSku: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty({ description: 'Số đơn vị nội bộ trong một mã của sàn (combo)' })
  @Column({ ...qty, default: 1 })
  qtyPerSku: number;
  @ApiPropertyOptional({ description: 'Mã sản phẩm trên sàn, cần khi đẩy tồn' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  platformItemId?: string;
  @ApiPropertyOptional({ description: 'Mã phân loại trên sàn, cần khi đẩy tồn' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  platformModelId?: string;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

export interface StatusEvent {
  status: string;
  at: string;
  applied: boolean;
}

/** Bảng `marketplace_orders` — Đơn từ sàn. Khóa chống trùng: gian hàng + mã đơn của sàn (QT-71). */
@Entity('marketplace_orders')
@Index('ux_marketplace_orders', ['shopId', 'platformOrderNo'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ix_marketplace_orders_status', ['status'])
export class MarketplaceOrderEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) shopId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) platformOrderNo: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  buyerName?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) orderedAt: Date;
  @ApiProperty() @Column({ type: 'varchar', length: 30 }) status: string;
  @ApiProperty({ description: 'Có dòng chưa ghép mã → hàng chờ (QT-72)' })
  @Column({ type: 'boolean', default: false })
  needsMapping: boolean;
  @ApiProperty() @Column(money) itemsAmount: number;
  @ApiProperty() @Column(money) sellerDiscount: number;
  @ApiProperty({ description: 'Giá trị bán = tiền hàng − người bán giảm' })
  @Column(money)
  saleAmount: number;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) deliveredAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) wmsSentAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) returnReceivedAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  returnCondition?: string;
  @ApiProperty() @Column({ type: 'jsonb', default: () => `'[]'` }) statusHistory: StatusEvent[];
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) settlementId?: string;
  @ApiPropertyOptional() @Column({ ...money, nullable: true, default: null }) settledNet?: number;
  @ManyToOne(() => MarketplaceShopEntity)
  @JoinColumn({ name: 'shopId' })
  shop?: MarketplaceShopEntity;
  @OneToMany(() => MarketplaceOrderLineEntity, l => l.order) lines?: MarketplaceOrderLineEntity[];
}

/** Bảng `marketplace_order_lines`. */
@Entity('marketplace_order_lines')
export class MarketplaceOrderLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) orderId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) platformSku: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) itemName: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 50, nullable: true })
  platformItemId?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 50, nullable: true })
  platformModelId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) productId?: string;
  @ApiProperty() @Column(qty) qty: number;
  @ApiPropertyOptional({ description: 'Số lượng theo đơn vị nội bộ' })
  @Column({ ...qty, nullable: true })
  baseQty?: number;
  @ApiProperty() @Column(money) unitPrice: number;
  @ApiProperty() @Column(money) sellerDiscount: number;
  @ApiProperty() @Column(money) saleAmount: number;
  @ManyToOne(() => MarketplaceOrderEntity, o => o.lines)
  @JoinColumn({ name: 'orderId' })
  order?: MarketplaceOrderEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

/** Bảng `marketplace_settlements` — Kỳ sàn trả tiền. */
@Entity('marketplace_settlements')
@Index('ux_marketplace_settlements', ['shopId', 'settlementNo'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class MarketplaceSettlementEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) shopId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) settlementNo: string;
  @ApiProperty() @Column({ type: 'date' }) periodFrom: string;
  @ApiProperty() @Column({ type: 'date' }) periodTo: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) paidAt?: string;
  @ApiProperty() @Column(money) totalSale: number;
  @ApiProperty() @Column(money) totalFee: number;
  @ApiProperty() @Column(money) totalNet: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) mismatchCount: number;
  @ManyToOne(() => MarketplaceShopEntity)
  @JoinColumn({ name: 'shopId' })
  shop?: MarketplaceShopEntity;
  @OneToMany(() => MarketplaceSettlementLineEntity, l => l.settlement)
  lines?: MarketplaceSettlementLineEntity[];
}

/** Bảng `marketplace_settlement_lines` — Đối soát từng đơn: giá trị bán, phí, tiền nhận. */
@Entity('marketplace_settlement_lines')
@Index('ux_marketplace_settlement_lines', ['settlementId', 'platformOrderNo'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class MarketplaceSettlementLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) settlementId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) orderId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) platformOrderNo: string;
  @ApiProperty() @Column(money) saleAmount: number;
  @ApiProperty() @Column(money) platformFee: number;
  @ApiProperty() @Column(money) shippingFee: number;
  @ApiProperty() @Column(money) otherFee: number;
  @ApiProperty() @Column(money) netAmount: number;
  @ApiProperty({
    enum: ['matched', 'amount_mismatch', 'net_mismatch', 'order_not_found', 'not_delivered'],
  })
  @Column({ type: 'varchar', length: 30 })
  matchStatus: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) note?: string;
  @ManyToOne(() => MarketplaceSettlementEntity, s => s.lines)
  @JoinColumn({ name: 'settlementId' })
  settlement?: MarketplaceSettlementEntity;
}

// ===================== Kênh nhà phân phối (NV-14) =====================

/** Bảng `distributor_profiles` — Thông tin kênh của khách là nhà phân phối. */
@Entity('distributor_profiles')
@Index('ux_distributor_profiles_customer', ['customerId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class DistributorProfileEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty({ description: 'Cấp 1, 2… (QT-82)' })
  @Column({ type: 'int', default: 1 })
  level: number;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) parentDistributorId?: string;
  @ApiProperty({ enum: ['warn', 'block'], description: 'Đơn vượt tồn: cảnh báo hay chặn (QT-79)' })
  @Column({ type: 'varchar', length: 10, default: 'warn' })
  stockPolicy: string;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => CustomerEntity)
  @JoinColumn({ name: 'parentDistributorId' })
  parentDistributor?: CustomerEntity;
}

/** Bảng `distributor_outlets` — Điểm bán thuộc nhà phân phối theo thời gian (QT-80). */
@Entity('distributor_outlets')
@Index('ix_distributor_outlets_outlet', ['outletId', 'itemGroupCode'])
export class DistributorOutletEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) distributorId: string;
  @ApiProperty() @Column({ type: 'uuid' }) outletId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50, default: 'ALL' }) itemGroupCode: string;
  @ApiProperty() @Column({ type: 'date' }) effectiveFrom: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) effectiveTo?: string;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'outletId' }) outlet?: CustomerEntity;
  @ManyToOne(() => CustomerEntity)
  @JoinColumn({ name: 'distributorId' })
  distributor?: CustomerEntity;
}

/** Bảng `distributor_orders` — Đơn nhà phân phối bán cho điểm bán (sell-out); không tính doanh thu công ty (QT-78). */
@Entity('distributor_orders')
@Index('ux_distributor_orders_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_distributor_orders_client_ref', ['clientRef'], {
  unique: true,
  where: '"isDeleted" = false AND "clientRef" IS NOT NULL',
})
export class DistributorOrderEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'uuid' }) distributorId: string;
  @ApiProperty() @Column({ type: 'uuid' }) outletId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) employeeId?: string;
  @ApiProperty() @Column({ type: 'date' }) orderDate: string;
  @ApiProperty({ enum: ['draft', 'confirmed', 'delivered', 'cancelled'] })
  @Column({ type: 'varchar', length: 20 })
  status: string;
  @ApiProperty() @Column(money) totalAmount: number;
  @ApiProperty({ description: 'Điểm bán không thuộc nhà phân phối này tại ngày đơn (QT-80)' })
  @Column({ type: 'boolean', default: false })
  outOfTerritory: boolean;
  @ApiProperty({ description: 'Vượt tồn nhà phân phối khi xác nhận (QT-79)' })
  @Column({ type: 'boolean', default: false })
  overStock: boolean;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;
  @ApiPropertyOptional({ description: 'Mã do máy tạo khi lấy đơn lúc mất mạng, chống trùng' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  clientRef?: string;
  @ApiPropertyOptional({ description: 'Đã kiểm chứng bán ra (QT-81)' })
  @Column({ type: 'timestamptz', nullable: true })
  verifiedAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  verifiedByName?: string;
  @ManyToOne(() => CustomerEntity)
  @JoinColumn({ name: 'distributorId' })
  distributor?: CustomerEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'outletId' }) outlet?: CustomerEntity;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
  @OneToMany(() => DistributorOrderLineEntity, l => l.order) lines?: DistributorOrderLineEntity[];
}

/** Bảng `distributor_order_lines`. */
@Entity('distributor_order_lines')
export class DistributorOrderLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) orderId: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column(qty) qty: number;
  @ApiProperty() @Column({ ...qty, default: 0 }) returnedQty: number;
  @ApiProperty() @Column(money) unitPrice: number;
  @ApiProperty() @Column(money) amount: number;
  @ManyToOne(() => DistributorOrderEntity, o => o.lines)
  @JoinColumn({ name: 'orderId' })
  order?: DistributorOrderEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

/** Bảng `distributor_stock_moves` — Sổ tồn nhà phân phối, chỉ ghi thêm. */
@Entity('distributor_stock_moves')
@Index('ix_distributor_stock_moves', ['distributorId', 'productId', 'moveDate'])
export class DistributorStockMoveEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) distributorId: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'date' }) moveDate: string;
  @ApiProperty({
    enum: ['opening', 'sell_in', 'return_to_company', 'sell_out', 'outlet_return', 'adjustment'],
  })
  @Column({ type: 'varchar', length: 30 })
  moveType: string;
  @ApiProperty() @Column(qty) qtyChange: number;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 30, nullable: true }) refType?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) refId?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) note?: string;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}
