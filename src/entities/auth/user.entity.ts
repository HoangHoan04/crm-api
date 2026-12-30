import { ApiProperty } from '@nestjs/swagger';
import { compare, hash } from 'bcrypt';
import { IsBoolean, IsString } from 'class-validator';
import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { PWD_SALT_ROUNDS } from '~/common/constants';
import { PrimaryBaseEntity } from '../base.entity';
import { EmployeeEntity } from './employee.entity';
import { UserRoleEntity } from './user-roles.entity';

/**
 * Bảng `users` — Tài khoản đăng nhập hệ thống.
 * Mỗi user liên kết tối đa 1 nhân viên (trừ admin).
 */
@Entity('users')
export class UserEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Tên đăng nhập (unique)' })
  @Column({ type: 'varchar', length: 100, unique: true })
  @IsString()
  username: string;

  @ApiProperty({ description: 'Mật khẩu đã bcrypt hash (cột password_hash)' })
  @Column({ type: 'varchar', length: 255 })
  @IsString()
  password: string;

  @ApiProperty({ description: 'true = super admin, bỏ qua RBAC' })
  @Column({ type: 'boolean', default: false })
  @IsBoolean()
  isAdmin: boolean;

  @OneToMany(() => UserRoleEntity, userRole => userRole.user)
  userRoles: UserRoleEntity[];

  @ApiProperty({ description: 'ID nhân viên liên kết (admin/quầy)' })
  @Column({ type: 'uuid', nullable: true })
  employeeId?: string;

  @ApiProperty({
    description: 'Nhà phân phối của tài khoản cổng (QT-83); trống là tài khoản nội bộ',
  })
  @Column({ type: 'uuid', nullable: true })
  customerId?: string;

  @ApiProperty({ description: 'Đăng ký/đăng nhập qua Google' })
  @Column({ type: 'boolean', default: false })
  @IsBoolean()
  isGoogle: boolean;

  @ApiProperty({ description: 'Sub/ID tài khoản Google OAuth' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  googleAccountId?: string;

  @ApiProperty({ description: 'Đăng ký/đăng nhập qua Apple' })
  @Column({ type: 'boolean', default: false })
  @IsBoolean()
  isApple: boolean;

  @ApiProperty({ description: 'Sub/ID tài khoản Apple Sign-In' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  appleAccountId?: string;

  @ApiProperty({ description: 'Firebase push notification token' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  fcmToken?: string;

  @ApiProperty({ description: 'Tên thiết bị đăng nhập gần nhất' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  deviceName?: string;

  @ApiProperty({ description: 'Model thiết bị (iPhone 15, SM-G991B...)' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  deviceModel?: string;

  @ApiProperty({ description: 'Tài khoản tương ứng ở Core Platform' })
  @Column({ type: 'varchar', length: 100, nullable: true, unique: true })
  coreUserId?: string | null;

  @ApiProperty({ description: 'Bị khóa theo lệnh của Core; chỉ Core mở lại' })
  @Column({ type: 'boolean', default: false })
  coreLocked: boolean;

  @Column({ type: 'boolean', default: false })
  mustChangePassword: boolean;

  @ManyToOne(() => EmployeeEntity, { nullable: true })
  @JoinColumn({ name: 'employeeId' })
  employee?: EmployeeEntity;

  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword() {
    if (this.password && !this.password.startsWith('$2')) {
      this.password = await hash(this.password, PWD_SALT_ROUNDS);
    }
  }

  comparePassword(pass: string) {
    return compare(pass, this.password);
  }
}
