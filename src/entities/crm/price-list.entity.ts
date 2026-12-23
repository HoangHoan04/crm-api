import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerGroupEntity } from './catalog.entity';
import { CustomerEntity } from './customer.entity';
import { ProductEntity } from './product.entity';

/**
 * Bảng `price_lists` — Bảng giá. QT-28: ưu tiên giá riêng của khách → loại khách → bảng giá chung,
 * chỉ lấy bảng đã duyệt và còn hiệu lực tại ngày báo giá.
 */
@Entity('price_lists')
@Index('ux_price_lists_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Check(`"validTo" IS NULL OR "validTo" >= "validFrom"`)
@Check(`"status" IN ('draft','approved','expired')`)
@Check(`"customerId" IS NULL OR "customerGroupId" IS NULL`)
export class PriceListEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10, default: 'VND' }) currency: string;
  @ApiProperty() @Column({ type: 'date' }) validFrom: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) validTo?: string;
  @ApiPropertyOptional({ description: 'Bảng giá riêng cho loại khách' })
  @Column({ type: 'uuid', nullable: true })
  customerGroupId?: string;
  @ApiPropertyOptional({ description: 'Bảng giá riêng cho một khách' })
  @Column({ type: 'uuid', nullable: true })
  customerId?: string;
  @ApiProperty({ description: 'draft | approved | expired' })
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) approvedBy?: string;

  @ManyToOne(() => CustomerGroupEntity, { nullable: true })
  @JoinColumn({ name: 'customerGroupId' })
  customerGroup?: CustomerGroupEntity;
  @ManyToOne(() => CustomerEntity, { nullable: true })
  @JoinColumn({ name: 'customerId' })
  customer?: CustomerEntity;
  @OneToMany(() => PriceListItemEntity, i => i.priceList) items?: PriceListItemEntity[];
}

/** Bảng `price_list_items` — Giá từng hàng, có thể nhiều bậc theo số lượng tối thiểu. */
@Entity('price_list_items')
@Index('ux_price_list_items_key', ['priceListId', 'productId', 'uomCode', 'minQty'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"unitPrice" >= 0`)
@Check(`"minQty" > 0`)
@Check(`"floorPrice" IS NULL OR "floorPrice" <= "unitPrice"`)
export class PriceListItemEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) priceListId: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) uomCode: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 4, default: 1 }) minQty: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) unitPrice: number;
  @ApiPropertyOptional({ description: 'Giá sàn: bán thấp hơn phải Giám đốc duyệt' })
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  floorPrice?: number;

  @ManyToOne(() => PriceListEntity, p => p.items)
  @JoinColumn({ name: 'priceListId' })
  priceList?: PriceListEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}
