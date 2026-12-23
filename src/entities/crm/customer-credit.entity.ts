import { ApiProperty } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';

/**
 * Bảng `customer_credits` — Hạn mức nợ theo ngày hiệu lực (QT-19, QT-33).
 * Lấy dòng có effectiveFrom gần nhất ≤ hôm nay. Người phụ trách khách không được tự đặt hạn mức.
 */
@Entity('customer_credits')
@Index('ux_customer_credits_customer_from', ['customerId', 'effectiveFrom'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"creditLimit" >= 0`)
@Check(`"maxOverdueDays" >= 0`)
@Check(`"controlLevel" IN ('block','warn','allow')`)
export class CustomerCreditEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) creditLimit: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) maxOverdueDays: number;
  @ApiProperty({ description: 'block: tạm giữ đơn | warn: chỉ cảnh báo | allow: không kiểm tra' })
  @Column({ type: 'varchar', length: 10, default: 'block' })
  controlLevel: string;
  @ApiProperty() @Column({ type: 'date' }) effectiveFrom: string;
  @ApiProperty() @Column({ type: 'uuid' }) approvedBy: string;

  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}
