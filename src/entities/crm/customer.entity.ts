import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerGroupEntity, LeadSourceEntity, TerritoryEntity } from './catalog.entity';

/**
 * Bảng `customers` — Khách hàng (tổ chức hoặc cá nhân), gồm cả nhà phân phối và điểm bán.
 * QT-02: một khách hàng chỉ có một hồ sơ. QT-17: mã số thuế là duy nhất.
 */
@Entity('customers')
@Index('ux_customers_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_customers_tax_code', ['taxCode'], {
  unique: true,
  where: '"isDeleted" = false AND "taxCode" IS NOT NULL',
})
@Index('ix_customers_phone_normalized', ['phoneNormalized'])
export class CustomerEntity extends PrimaryBaseEntity {
  @ApiPropertyOptional({ description: 'Giá trị các trường tùy chỉnh khai ở Core' })
  @Column({ type: 'jsonb', nullable: true })
  customData?: Record<string, any> | null;

  @ApiPropertyOptional({ description: 'Vĩ độ điểm bán (đi tuyến)' })
  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  latitude?: number;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  longitude?: number;
  @ApiPropertyOptional({ description: 'Giờ mở cửa, để xếp tuyến ghé (K-17)' })
  @Column({ type: 'varchar', length: 5, nullable: true })
  openFrom?: string | null;
  @ApiPropertyOptional({ description: 'Giờ đóng cửa' })
  @Column({ type: 'varchar', length: 5, nullable: true })
  openTo?: string | null;

  @ApiProperty({ description: 'Mã khách hàng' })
  @Column({ type: 'varchar', length: 50 })
  code: string;

  @ApiProperty({ description: 'Tên pháp lý hoặc họ tên' })
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @ApiProperty({ description: 'company | individual' })
  @Column({ type: 'varchar', length: 20 })
  customerType: string;

  @ApiPropertyOptional({ description: 'Mã số thuế' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  taxCode?: string;

  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) customerGroupId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) territoryId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) leadSourceId?: string;

  @ApiProperty({ description: 'Nhân viên phụ trách chính (QT-01)' })
  @Column({ type: 'uuid' })
  ownerEmployeeId: string;

  @ApiPropertyOptional({ description: 'Công ty mẹ' })
  @Column({ type: 'uuid', nullable: true })
  parentCustomerId?: string;

  @ApiProperty({ description: 'direct | distributor | outlet | marketplace_buyer' })
  @Column({ type: 'varchar', length: 30, default: 'direct' })
  channelRole: string;

  @ApiPropertyOptional() @Column({ type: 'varchar', length: 50, nullable: true }) rank?: string;
  @ApiPropertyOptional({ description: 'Hạng thành viên theo doanh số (K-09)' })
  @Column({ type: 'uuid', nullable: true })
  tierId?: string | null;
  @ApiPropertyOptional({ description: 'Giữ hạng ít nhất đến hết ngày này' })
  @Column({ type: 'date', nullable: true })
  tierHoldUntil?: string | null;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 20, nullable: true }) phone?: string;

  @ApiPropertyOptional({ description: 'Số điện thoại đã chuẩn hóa để kiểm tra trùng' })
  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNormalized?: string;

  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) email?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  industry?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) address?: string;

  @ApiPropertyOptional({ description: 'Đã gộp vào hồ sơ này (QT-20)' })
  @Column({ type: 'uuid', nullable: true })
  mergedIntoId?: string;

  @ManyToOne(() => CustomerGroupEntity, { nullable: true })
  @JoinColumn({ name: 'customerGroupId' })
  customerGroup?: CustomerGroupEntity;

  @ManyToOne(() => TerritoryEntity, { nullable: true })
  @JoinColumn({ name: 'territoryId' })
  territory?: TerritoryEntity;

  @ManyToOne(() => LeadSourceEntity, { nullable: true })
  @JoinColumn({ name: 'leadSourceId' })
  leadSource?: LeadSourceEntity;

  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;

  @ManyToOne(() => CustomerEntity, { nullable: true })
  @JoinColumn({ name: 'parentCustomerId' })
  parentCustomer?: CustomerEntity;
}
