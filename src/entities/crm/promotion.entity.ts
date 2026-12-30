import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CatalogBaseEntity } from './catalog.entity';

const money = { type: 'numeric', precision: 18, scale: 2 } as const;

export const PROMOTION_TYPES = ['order', 'product', 'buy_get'];
export const PROMOTION_CHANNELS = ['direct', 'pos', 'portal'];

/** Khuyến mại đã áp trên chứng từ, giữ nguyên để chương trình đổi sau này không làm sai số cũ. */
export interface AppliedPromotion {
  promotionId: string;
  code: string;
  name: string;
  amount: number;
  codeId?: string | null;
  couponCode?: string | null;
}

/** Bảng `promotions`: chương trình khuyến mại, dùng chung cho đơn hàng và quầy (K-04). */
@Entity('promotions')
@Index('ux_promotions_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Check(`"promoType" IN ('order','product','buy_get')`)
@Check(`"validTo" IS NULL OR "validTo" >= "validFrom"`)
@Check(`"discountPercent" BETWEEN 0 AND 100`)
@Check(`"discountAmount" >= 0 AND "minAmount" >= 0 AND "usedCount" >= 0`)
export class PromotionEntity extends CatalogBaseEntity {
  @ApiProperty({ enum: PROMOTION_TYPES })
  @Column({ type: 'varchar', length: 20 })
  promoType: string;
  @ApiProperty() @Column({ type: 'date' }) validFrom: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) validTo?: string | null;
  @ApiPropertyOptional({ description: 'Giờ vàng: từ giờ, dạng HH:mm theo giờ Việt Nam' })
  @Column({ type: 'varchar', length: 5, nullable: true })
  timeFrom?: string | null;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 5, nullable: true }) timeTo?:
    string | null;
  @ApiProperty({ description: 'Thứ được áp dụng, 1 là thứ hai, 7 là chủ nhật; rỗng là mọi ngày' })
  @Column({ type: 'jsonb', default: [] })
  weekdays: number[];
  @ApiProperty({ enum: PROMOTION_CHANNELS, isArray: true })
  @Column({ type: 'jsonb', default: ['direct', 'pos'] })
  channels: string[];
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) customerGroupId?: string | null;
  @ApiPropertyOptional({ description: 'Chỉ cho khách từ hạng này trở lên (K-09)' })
  @Column({ type: 'uuid', nullable: true })
  minTierId?: string | null;
  @ApiProperty({ description: 'Tiền hàng trước thuế tối thiểu' })
  @Column({ ...money, default: 0 })
  minAmount: number;
  @ApiProperty({ description: 'Hàng được giảm hoặc hàng phải mua; rỗng là mọi hàng' })
  @Column({ type: 'jsonb', default: [] })
  productIds: string[];
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  discountPercent: number;
  @ApiProperty({ description: 'Giảm tiền: cả hóa đơn, hoặc mỗi đơn vị hàng' })
  @Column({ ...money, default: 0 })
  discountAmount: number;
  @ApiPropertyOptional() @Column({ ...money, nullable: true }) maxDiscount?: number | null;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 3, nullable: true })
  buyQty?: number | null;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 3, nullable: true })
  getQty?: number | null;
  @ApiPropertyOptional({ description: 'Hàng tặng; trống là tặng chính hàng đã mua' })
  @Column({ type: 'uuid', nullable: true })
  getProductId?: string | null;
  @ApiProperty({ description: 'Chỉ áp khi khách đưa mã' })
  @Column({ type: 'boolean', default: false })
  requiresCode: boolean;
  @ApiProperty({ description: 'Cho cộng với chương trình khác' })
  @Column({ type: 'boolean', default: false })
  stackable: boolean;
  @ApiProperty({ description: 'Số nhỏ tính trước' })
  @Column({ type: 'int', default: 100 })
  priority: number;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) usageLimit?: number | null;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) perCustomerLimit?: number | null;
  @ApiProperty() @Column({ type: 'int', default: 0 }) usedCount: number;
}

/** Bảng `promotion_codes`: mã giảm giá của chương trình. */
@Entity('promotion_codes')
@Index('ux_promotion_codes_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_promotion_codes_promotion', ['promotionId'])
export class PromotionCodeEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) promotionId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiPropertyOptional({ description: 'Chỉ khách này dùng được' })
  @Column({ type: 'uuid', nullable: true })
  customerId?: string | null;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) usageLimit?: number | null;
  @ApiProperty() @Column({ type: 'int', default: 0 }) usedCount: number;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) expiresOn?: string | null;
  @ManyToOne(() => PromotionEntity)
  @JoinColumn({ name: 'promotionId' })
  promotion?: PromotionEntity;
}

/** Bảng `promotion_uses`: mỗi lần chương trình được dùng trên một chứng từ. */
@Entity('promotion_uses')
@Index('ux_promotion_uses_doc', ['docType', 'docId', 'promotionId'], {
  unique: true,
  where: '"isDeleted" = false AND "releasedAt" IS NULL',
})
@Index('ix_promotion_uses_customer', ['promotionId', 'customerId'])
export class PromotionUseEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) promotionId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) codeId?: string | null;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty({ enum: ['sales_order', 'pos_sale'] })
  @Column({ type: 'varchar', length: 20 })
  docType: string;
  @ApiProperty() @Column({ type: 'uuid' }) docId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) docCode: string;
  @ApiProperty() @Column(money) discountAmount: number;
  @ApiProperty({ description: 'Tiền hàng trước thuế sau giảm của chứng từ' })
  @Column(money)
  netAmount: number;
  @ApiPropertyOptional({ description: 'Chứng từ bị hủy, lượt dùng trả lại' })
  @Column({ type: 'timestamptz', nullable: true })
  releasedAt?: Date | null;
}
