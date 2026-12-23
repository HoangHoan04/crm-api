import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/**
 * Bảng `verify_otp` — Mã OTP xác thực SĐT/email qua Zalo hoặc Email.
 */
@Entity('verify_otp')
export class VerifyOtpEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Mã OTP gửi cho user' })
  @Column({ type: 'varchar', length: 10 })
  otpCode: string;

  @ApiPropertyOptional({ description: 'SĐT nhận OTP (1 trong 2 bắt buộc)' })
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone?: string;

  @ApiPropertyOptional({ description: 'Email nhận OTP' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  email?: string;

  @ApiProperty({ description: 'Kênh gửi: ZALO | EMAIL' })
  @Column({ type: 'varchar', length: 10 })
  sendMethod: string;

  @ApiProperty({ description: 'Thời điểm hết hạn OTP' })
  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @ApiPropertyOptional({ description: 'Lỗi gateway nếu gửi thất bại' })
  @Column({ type: 'text', nullable: true })
  error?: string;
}
