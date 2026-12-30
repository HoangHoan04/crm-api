import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { RoleEntity } from './role.entity';
import { UserEntity } from './user.entity';

/**
 * Bảng `user_roles` — Gán vai trò RBAC cho user (N-N users ↔ roles).
 */
@Entity('user_roles')
export class UserRoleEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'ID của người dùng' })
  @Column({ type: 'uuid' })
  userId: string;

  @ApiProperty({ description: 'ID của vai trò' })
  @Column({ type: 'uuid' })
  roleId: string;

  @ApiProperty({ description: 'Ngày được gán vai trò cho người dùng' })
  @Column({ type: 'timestamptz', nullable: true, default: () => 'now()' })
  assignedDate?: Date;

  @ApiProperty({ description: 'Ghi chú về vai trò của người dùng' })
  @Column({ type: 'text', nullable: true })
  description?: string;

  @ApiProperty({ description: 'Do Core gán; đồng bộ lại thì Core được gỡ' })
  @Column({ type: 'boolean', default: false })
  fromCore: boolean;

  @ManyToOne(() => UserEntity, user => user.userRoles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: UserEntity;

  @ManyToOne(() => RoleEntity, role => role.userRoles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roleId' })
  role: RoleEntity;
}
