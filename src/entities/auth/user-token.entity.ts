import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { UserEntity } from './user.entity';

/**
 * Bảng `user_tokens` — Phiên đăng nhập / JWT session theo thiết bị.
 * Mỗi cặp (user_id, device_id, client_type) tương ứng một phiên, hỗ trợ revoke từng thiết bị.
 */
@Entity('user_tokens')
export class UserTokenEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'ID người dùng (FK → users)' })
  @Column({ type: 'uuid' })
  userId: string;

  @ApiPropertyOptional({ description: 'JWT access token hiện tại' })
  @Column({ type: 'text', nullable: true })
  accessToken?: string;

  @ApiPropertyOptional({ description: 'JWT refresh token (rotation)' })
  @Column({ type: 'text', nullable: true })
  refreshToken?: string;

  @ApiPropertyOptional({ description: 'IP client khi đăng nhập' })
  @Column({ type: 'inet', nullable: true })
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'User-Agent / thông tin thiết bị' })
  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  @ApiProperty({ description: 'Loại client' })
  @Column({ type: 'varchar', length: 20 })
  clientType: string;

  @ApiProperty({ description: 'UUID thiết bị từ header tokenid' })
  @Column({ type: 'varchar', length: 100, name: 'deviceId' })
  tokenId: string;

  @ApiPropertyOptional({ description: 'Phiên của Core nếu đăng nhập qua Core' })
  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  coreSid?: string | null;

  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: UserEntity;
}
