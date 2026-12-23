import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index } from 'typeorm';
import { CatalogBaseEntity } from './catalog.entity';

/**
 * Bảng `sales_stages` — Giai đoạn cơ hội.
 * QT-08: giai đoạn Thắng luôn 100%, Thua luôn 0%.
 */
@Entity('sales_stages')
@Index('ux_sales_stages_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_sales_stages_stage_order', ['stageOrder'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"probability" BETWEEN 0 AND 100`)
@Check(`"stageType" <> 'won' OR "probability" = 100`)
@Check(`"stageType" <> 'lost' OR "probability" = 0`)
export class SalesStageEntity extends CatalogBaseEntity {
  @ApiProperty({ description: 'Thứ tự hiển thị trên phễu' })
  @Column({ type: 'int' })
  stageOrder: number;

  @ApiProperty({ description: 'open | won | lost' })
  @Column({ type: 'varchar', length: 10 })
  stageType: string;

  @ApiProperty({ description: 'Xác suất mặc định (%)' })
  @Column({ type: 'numeric', precision: 7, scale: 4 })
  probability: number;

  @ApiPropertyOptional({ description: 'Điều kiện để vào giai đoạn' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  entryCriteria?: string;
}
