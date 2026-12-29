import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index } from 'typeorm';
import { CatalogBaseEntity } from './catalog.entity';

/**
 * Bảng `products` — bản sao hàng hóa dùng để báo giá, bán hàng.
 * Trong hệ thống đầy đủ, dữ liệu này đồng bộ từ Kho vận (sourceUpdatedAt); khi chạy riêng CRM thì nhập tay.
 */
@Entity('products')
@Index('ux_products_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Check(`"vatRate" BETWEEN 0 AND 100`)
export class ProductEntity extends CatalogBaseEntity {
  @ApiProperty({ description: 'Đơn vị tính cơ bản' })
  @Column({ type: 'varchar', length: 50 })
  uomCode: string;
  @ApiProperty({ description: 'Thuế suất GTGT (%)' })
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 10 })
  vatRate: number;
  @ApiPropertyOptional({ description: 'Giá vốn chuẩn, dùng tính lãi gộp' })
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  standardCost?: number;
  @ApiPropertyOptional({ description: 'Số tháng bảo hành; trống hoặc 0 là không bảo hành' })
  @Column({ type: 'int', nullable: true })
  warrantyMonths?: number;
  @ApiPropertyOptional({ description: 'Lần cập nhật cuối từ Kho vận' })
  @Column({ type: 'timestamptz', nullable: true })
  sourceUpdatedAt?: Date;
  @ApiPropertyOptional({ description: 'Mã hàng ở Kho vận; có thì mã, tên, đơn vị do Kho vận giữ' })
  @Index('ux_products_wms_item', { unique: true, where: '"isDeleted" = false' })
  @Column({ type: 'uuid', nullable: true })
  wmsItemId?: string;
  @ApiProperty({ description: 'Dịch vụ, không xuất kho' })
  @Column({ type: 'boolean', default: false })
  isService: boolean;
}
