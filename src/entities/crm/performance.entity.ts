import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { SalesOrderEntity } from './sales-order.entity';

const money = { type: 'numeric', precision: 18, scale: 2, default: 0 } as const;

/** Bảng `sales_teams` — Nhóm bán hàng; trưởng nhóm thấy dữ liệu cả nhóm (QT-58). */
@Entity('sales_teams')
@Index('ux_sales_teams_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class SalesTeamEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) leaderEmployeeId?: string;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'leaderEmployeeId' })
  leader?: EmployeeEntity;
  @OneToMany(() => SalesTeamMemberEntity, m => m.team) members?: SalesTeamMemberEntity[];
}

/** Bảng `sales_team_members` — Mỗi nhân viên thuộc một nhóm. */
@Entity('sales_team_members')
@Index('ux_sales_team_members_employee', ['employeeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class SalesTeamMemberEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) teamId: string;
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ManyToOne(() => SalesTeamEntity, t => t.members)
  @JoinColumn({ name: 'teamId' })
  team?: SalesTeamEntity;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
}

/** Bảng `sales_targets` — Mục tiêu theo kỳ (tháng YYYY-MM hoặc quý YYYY-Qn) cho công ty, nhóm, cá nhân. */
@Entity('sales_targets')
@Index('ux_sales_targets', ['period', 'level', 'metric', 'teamId', 'employeeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class SalesTargetEntity extends PrimaryBaseEntity {
  @ApiProperty({ example: '2027-01 hoặc 2027-Q1' })
  @Column({ type: 'varchar', length: 7 })
  period: string;
  @ApiProperty({ enum: ['company', 'team', 'employee'] })
  @Column({ type: 'varchar', length: 20 })
  level: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) teamId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) employeeId?: string;
  @ApiProperty({
    enum: ['booked', 'revenue', 'collection'],
    description: 'Doanh số chốt, doanh thu, tiền thu (QT-40)',
  })
  @Column({ type: 'varchar', length: 20 })
  metric: string;
  @ApiProperty() @Column(money) targetAmount: number;
  @ManyToOne(() => SalesTeamEntity) @JoinColumn({ name: 'teamId' }) team?: SalesTeamEntity;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
}

/** Bảng `commission_policies` — Chính sách hoa hồng có ngày hiệu lực (QT-55). Tính trên tiền thu trước thuế. */
@Entity('commission_policies')
@Index('ux_commission_policies_from', ['effectiveFrom'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class CommissionPolicyEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) ratePercent: number;
  @ApiProperty() @Column({ type: 'date' }) effectiveFrom: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) effectiveTo?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;
}

/** Bảng `order_commission_splits` — Chia hoa hồng trên đơn; tổng = 100% (QT-53). */
@Entity('order_commission_splits')
@Index('ux_order_commission_splits', ['salesOrderId', 'employeeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class OrderCommissionSplitEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) salesOrderId: string;
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 5, scale: 2 }) sharePercent: number;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
  @ManyToOne(() => SalesOrderEntity)
  @JoinColumn({ name: 'salesOrderId' })
  salesOrder?: SalesOrderEntity;
}

/** Bảng `commission_periods` — Kỳ hoa hồng theo tháng; đã khóa thì không sửa (QT-54). */
@Entity('commission_periods')
@Index('ux_commission_periods', ['period'], { unique: true, where: '"isDeleted" = false' })
export class CommissionPeriodEntity extends PrimaryBaseEntity {
  @ApiProperty({ example: '2027-01' }) @Column({ type: 'varchar', length: 7 }) period: string;
  @ApiProperty({ enum: ['open', 'locked', 'approved', 'exported'] })
  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) lockedAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  lockedByName?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  approvedByName?: string;
  @ApiPropertyOptional({ description: 'Lần gửi gần nhất sang bảng lương HRM' })
  @Column({ type: 'timestamptz', nullable: true })
  hrmSentAt?: Date;
  @ApiProperty() @Column(money) totalAmount: number;
}

/** Bảng `commission_entries` — Dòng hoa hồng: từ tiền thu (dương) hoặc hoàn tiền (âm). */
@Entity('commission_entries')
@Index('ix_commission_entries_period', ['periodId', 'employeeId'])
@Index('ux_commission_entries_source', ['allocationId', 'employeeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class CommissionEntryEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) periodId: string;
  @ApiProperty() @Column({ type: 'uuid' }) employeeId: string;
  @ApiProperty() @Column({ type: 'uuid' }) salesOrderId: string;
  @ApiProperty() @Column({ type: 'uuid' }) allocationId: string;
  @ApiProperty({ description: 'Tiền thu trước thuế' }) @Column(money) baseAmount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) ratePercent: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 5, scale: 2 }) sharePercent: number;
  @ApiProperty() @Column(money) amount: number;
  @ApiProperty({ enum: ['pending', 'confirmed', 'disputed'] })
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  disputeNote?: string;
  @ManyToOne(() => EmployeeEntity) @JoinColumn({ name: 'employeeId' }) employee?: EmployeeEntity;
  @ManyToOne(() => SalesOrderEntity)
  @JoinColumn({ name: 'salesOrderId' })
  salesOrder?: SalesOrderEntity;
}

/** Bảng `forecast_snapshots` — Dự báo chụp đầu tháng, để tính sai lệch dự báo. */
@Entity('forecast_snapshots')
@Index('ux_forecast_snapshots', ['period', 'ownerEmployeeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class ForecastSnapshotEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 7 }) period: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiProperty({ description: 'Dự báo gia quyền đóng trong tháng' })
  @Column(money)
  weightedAmount: number;
  @ApiProperty({ description: 'Cơ hội loại cam kết' }) @Column(money) commitAmount: number;
}
