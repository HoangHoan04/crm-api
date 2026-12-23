import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { EmployeeEntity } from '../auth/employee.entity';

/** Cột chung của các danh mục có mã và tên. */
export abstract class CatalogBaseEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Mã (duy nhất trong các bản ghi chưa xóa)' })
  @Column({ type: 'varchar', length: 50 })
  code: string;

  @ApiProperty({ description: 'Tên' })
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @ApiPropertyOptional({ description: 'Mô tả' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string;
}

/** Bảng `lead_sources` — Nguồn tiềm năng (web, mạng xã hội, hội chợ, giới thiệu...). */
@Entity('lead_sources')
@Index('ux_lead_sources_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class LeadSourceEntity extends CatalogBaseEntity {
  @ApiProperty({
    description: 'Kênh: web | social | phone | event | referral | marketplace | other',
  })
  @Column({ type: 'varchar', length: 30, default: 'other' })
  channel: string;
}

/** Bảng `reason_codes` — Lý do loại tiềm năng, thua cơ hội, trả hàng, đóng phiếu. */
@Entity('reason_codes')
@Index('ux_reason_codes_applies_to_code', ['appliesTo', 'code'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class ReasonCodeEntity extends CatalogBaseEntity {
  @ApiProperty({ description: 'lead_disqualify | opportunity_lost | return | ticket_close' })
  @Column({ type: 'varchar', length: 30 })
  appliesTo: string;
}

/** Bảng `customer_groups` — Loại khách hàng (đại lý, dự án, bán lẻ...). */
@Entity('customer_groups')
@Index('ux_customer_groups_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class CustomerGroupEntity extends CatalogBaseEntity {}

/** Bảng `territories` — Khu vực bán hàng, dạng cây. */
@Entity('territories')
@Index('ux_territories_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class TerritoryEntity extends CatalogBaseEntity {
  @ApiPropertyOptional({ description: 'Khu vực cha' })
  @Column({ type: 'uuid', nullable: true })
  parentId?: string;

  @ApiPropertyOptional({ description: 'Nhân viên quản lý khu vực' })
  @Column({ type: 'uuid', nullable: true })
  managerEmployeeId?: string;

  @ManyToOne(() => TerritoryEntity, { nullable: true })
  @JoinColumn({ name: 'parentId' })
  parent?: TerritoryEntity;

  @ManyToOne(() => EmployeeEntity, { nullable: true })
  @JoinColumn({ name: 'managerEmployeeId' })
  managerEmployee?: EmployeeEntity;
}
