import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Bảng `user_devices` — Thiết bị nhận thông báo đẩy của người dùng. */
@Entity('user_devices')
@Index('ux_user_devices_token', ['pushToken'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_user_devices_user', ['userId'])
export class UserDeviceEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) userId: string;
  @ApiProperty({ description: 'ExponentPushToken[...]' })
  @Column({ type: 'varchar', length: 255 })
  pushToken: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 20, nullable: true }) platform?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  deviceName?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) lastSeenAt: Date;
}

/** Bảng `web_push_subscriptions` — Trình duyệt đã cho phép nhận thông báo (K-03). */
@Entity('web_push_subscriptions')
@Index('ux_web_push_endpoint', ['endpoint'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_web_push_user', ['userId'])
export class WebPushSubscriptionEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) userId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 1000 }) endpoint: string;
  @ApiProperty() @Column({ type: 'varchar', length: 200 }) p256dh: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) auth: string;
}

/** Bảng `notifications` — Hộp thông báo của người dùng, kiêm hàng đợi đẩy ra điện thoại. */
@Entity('notifications')
@Index('ix_notifications_user', ['userId', 'createdDate'])
@Index('ix_notifications_push', ['pushStatus'])
export class NotificationEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) userId: string;
  @ApiProperty({
    description: 'task | ticket | sla | approval | order | lead | call | message | system',
  })
  @Column({ type: 'varchar', length: 20 })
  kind: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) title: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 1000, nullable: true }) body?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 30, nullable: true }) refType?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) refId?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) readAt?: Date;
  @ApiPropertyOptional({ description: 'Đã chuyển sang hộp thông báo của Core' })
  @Column({ type: 'timestamptz', nullable: true })
  coreSentAt?: Date | null;
  @ApiProperty({ enum: ['pending', 'sent', 'no_device', 'failed'] })
  @Column({ type: 'varchar', length: 20, default: 'pending' })
  pushStatus: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) pushAttempts: number;
}
