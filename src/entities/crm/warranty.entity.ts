import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';
import { ProductEntity } from './product.entity';

/** Bảng `warranties` — Quyền bảo hành theo số sê-ri (NV-09). */
@Entity('warranties')
@Index('ux_warranties_serial', ['productId', 'serialNo'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ix_warranties_customer', ['customerId'])
export class WarrantyEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) serialNo: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) salesOrderId?: string;
  @ApiProperty() @Column({ type: 'date' }) deliveredDate: string;
  @ApiProperty() @Column({ type: 'int' }) warrantyMonths: number;
  @ApiProperty({ description: 'Ngày cuối còn bảo hành' })
  @Column({ type: 'date' })
  expiresAt: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}

/** Bảng `warranty_claims` — Phiếu bảo hành, sửa chữa. */
@Entity('warranty_claims')
@Index('ux_warranty_claims_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_warranty_claims_warranty', ['warrantyId'])
@Check(`"status" IN ('received','in_repair','ready','returned','rejected')`)
export class WarrantyClaimEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'uuid' }) warrantyId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) ticketId?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) receivedAt: Date;
  @ApiProperty({ description: 'Còn hạn bảo hành lúc nhận; hết hạn thì báo giá sửa chữa' })
  @Column({ type: 'boolean' })
  inWarranty: boolean;
  @ApiProperty() @Column({ type: 'text' }) issue: string;
  @ApiPropertyOptional({ description: 'Vị trí để hàng lỗi, tách khỏi hàng bán' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  defectLocation?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'received' }) status: string;
  @ApiPropertyOptional({ enum: ['repair', 'replace', 'paid_repair'] })
  @Column({ type: 'varchar', length: 20, nullable: true })
  resolution?: string;
  @ApiPropertyOptional({ description: 'Phí sửa khi hết hạn bảo hành, khách đã đồng ý' })
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  repairFee?: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  replacementSerialNo?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) workNote?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) returnedAt?: Date;
  @ManyToOne(() => WarrantyEntity) @JoinColumn({ name: 'warrantyId' }) warranty?: WarrantyEntity;
}

/** Bảng `distributor_bonus_schemes` — Chính sách thưởng nhà phân phối theo bán ra đã kiểm chứng (QT-81). */
@Entity('distributor_bonus_schemes')
export class DistributorBonusSchemeEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ description: 'Bán ra tối thiểu trong tháng để được thưởng' })
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  minSellOut: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) ratePercent: number;
  @ApiProperty() @Column({ type: 'date' }) effectiveFrom: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) effectiveTo?: string;
}

/** Bảng `distributor_bonuses` — Thưởng đã chốt theo tháng. */
@Entity('distributor_bonuses')
@Index('ux_distributor_bonuses', ['distributorId', 'period'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class DistributorBonusEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) distributorId: string;
  @ApiProperty({ example: '2026-12' }) @Column({ type: 'varchar', length: 7 }) period: string;
  @ApiProperty() @Column({ type: 'uuid' }) schemeId: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) verifiedSellOut: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) ratePercent: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) amount: number;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) approvedByName: string;
  @ManyToOne(() => CustomerEntity)
  @JoinColumn({ name: 'distributorId' })
  distributor?: CustomerEntity;
}
