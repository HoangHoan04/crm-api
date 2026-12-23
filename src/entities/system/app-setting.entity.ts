import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/**
 * Bảng `app_settings` — Cấu hình hệ thống dạng key-value theo tab admin.
 */
@Entity('app_settings')
export class AppSettingEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Khóa cấu hình (unique)' })
  @Column({ type: 'varchar', length: 100, unique: true })
  settingKey: string;

  @ApiProperty({ description: 'Tab UI' })
  @Column({ type: 'varchar', length: 50 })
  tab: string;

  @ApiProperty({ description: 'Kiểu field' })
  @Column({ type: 'varchar', length: 20 })
  fieldType: string;

  @ApiPropertyOptional({ description: 'Giá trị cấu hình (string hóa)' })
  @Column({ type: 'text', nullable: true })
  value?: string;
}
