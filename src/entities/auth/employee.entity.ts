import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/**
 * Bảng `employees` — Hồ sơ nhân viên (quản lý, lễ tân, sale...).
 * Liên kết `users.employee_id` để đăng nhập admin.
 */
@Entity('employees')
export class EmployeeEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Mã nhân viên' })
  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @ApiProperty({ description: 'Họ tên nhân viên' })
  @Column({ type: 'varchar', length: 255 })
  fullName: string;

  @ApiProperty({ description: 'Giới tính của nhân viên' })
  @Column({ type: 'varchar', length: 10 })
  gender: string;

  @ApiProperty({ description: 'Số điện thoại của nhân viên' })
  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @ApiProperty({ description: 'Địa chỉ email của nhân viên' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  email?: string;

  @ApiProperty({ description: 'Ngày sinh của nhân viên' })
  @Column({ type: 'date', nullable: true })
  birthday?: Date;

  @ApiProperty({ description: 'URL của hình ảnh đại diện' })
  @Column({ type: 'text', nullable: true })
  avatarUrl?: string;

  @ApiProperty({ description: 'Mô tả về nhân viên' })
  @Column({ type: 'text', nullable: true })
  description?: string;
}
