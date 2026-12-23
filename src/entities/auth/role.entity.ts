import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity, OneToMany } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { UserRoleEntity } from './user-roles.entity';

/**
 * Bảng `roles` — Vai trò RBAC (quyền theo permission key + allow/deny API path).
 * Gán cho user qua bảng `user_roles`.
 */
@Entity('roles')
export class RoleEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Mã vai trò' })
  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @ApiProperty({ description: 'Tên vai trò' })
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @ApiProperty({ description: 'Mô tả về vai trò' })
  @Column({ type: 'text', nullable: true })
  description?: string;

  @ApiProperty({ description: 'Danh sách quyền hạn của vai trò' })
  @Column({ type: 'text', nullable: true })
  permissionKeys?: string;

  @ApiProperty({ description: 'Danh sách các đường dẫn API mà vai trò này được phép truy cập' })
  @Column({ type: 'text', nullable: true })
  apiAllowPaths?: string;

  @ApiProperty({
    description: 'Danh sách các đường dẫn API mà vai trò này không được phép truy cập',
  })
  @Column({ type: 'text', nullable: true })
  apiDenyPaths?: string;

  @OneToMany(() => UserRoleEntity, userRole => userRole.role)
  userRoles: UserRoleEntity[];
}
