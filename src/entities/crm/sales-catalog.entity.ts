import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CatalogBaseEntity } from './catalog.entity';

/** Bảng `payment_terms` — Điều khoản thanh toán: % đặt cọc, số ngày nợ, mốc tính hạn. */
@Entity('payment_terms')
@Index('ux_payment_terms_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Check(`"depositPercent" BETWEEN 0 AND 100`)
@Check(`"creditDays" >= 0`)
@Check(`"dueBasis" IN ('order_date','invoice_date','delivery_date')`)
export class PaymentTermEntity extends CatalogBaseEntity {
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  depositPercent: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) creditDays: number;
  @ApiProperty({ description: 'order_date | invoice_date | delivery_date' })
  @Column({ type: 'varchar', length: 30, default: 'invoice_date' })
  dueBasis: string;
}

/**
 * Bảng `discount_approval_rules` — Ma trận duyệt chiết khấu (QT-29).
 * Mức 0 là nhân viên tự quyết. Báo giá có tổng chiết khấu vượt maxDiscountPercent của mức nào
 * thì phải người có vai trò của mức cao hơn duyệt. Bán dưới giá sàn luôn cần mức cao nhất.
 */
@Entity('discount_approval_rules')
@Index('ux_discount_approval_rules_level', ['level'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"maxDiscountPercent" BETWEEN 0 AND 100`)
@Check(`"level" >= 0`)
export class DiscountApprovalRuleEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'int' }) level: number;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ description: 'Tổng chiết khấu tối đa mức này được duyệt (%)' })
  @Column({ type: 'numeric', precision: 7, scale: 4 })
  maxDiscountPercent: number;
  @ApiPropertyOptional({ description: 'Mã vai trò được duyệt ở mức này; mức 0 để trống' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  approverRoleCode?: string;
}
