import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { IsUUID } from 'class-validator';
import {
  Check,
  Column,
  CreateDateColumn,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

/**
 * 10 cột kế thừa của mọi bảng (theo thiết kế CSDL CRM):
 * id, createdBy, createdDate, updatedBy, updatedDate, isDeleted, isActive, deletedAt, deletedBy, version.
 *
 * Quy tắc:
 * - isDeleted = true  → bắt buộc có deletedAt (ràng buộc CHECK trong migration).
 * - isActive = false  → ngừng dùng, vẫn hiện trong lịch sử; isDeleted = true → ẩn khỏi mọi màn hình.
 * - version tăng 1 mỗi lần sửa, dùng làm khóa lạc quan.
 */
@Check(
  `("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)`,
)
export class PrimaryBaseEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  @IsUUID()
  id?: string;

  @ApiPropertyOptional({ description: 'Id người tạo' })
  @Column({ type: 'uuid', nullable: false })
  createdBy: string | null;

  @Index()
  @ApiProperty({ description: 'Thời điểm tạo' })
  @CreateDateColumn({ type: 'timestamptz' })
  createdDate: Date;

  @ApiPropertyOptional({ description: 'Người sửa gần nhất' })
  @Column({ type: 'uuid', nullable: true })
  updatedBy?: string | null;

  @ApiPropertyOptional({ description: 'Thời điểm sửa gần nhất' })
  @UpdateDateColumn({ type: 'timestamptz', nullable: true })
  updatedDate?: Date;

  @ApiProperty({ description: 'Đã xóa mềm' })
  @Column({ type: 'boolean', default: false })
  isDeleted?: boolean;

  @ApiProperty({ description: 'Đang dùng' })
  @Column({ type: 'boolean', default: true })
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Thời điểm xóa mềm' })
  @Column({ type: 'timestamptz', nullable: true })
  deletedAt?: Date | null;

  @ApiPropertyOptional({ description: 'Người xóa' })
  @Column({ type: 'uuid', nullable: true })
  deletedBy?: string | null;

  @Exclude()
  @VersionColumn({ default: 1 })
  version?: number;
}
