import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column } from 'typeorm';
import { PrimaryBaseEntity } from './base.entity';

/** Base cho các bảng file_<module> — kế thừa đầy đủ audit từ PrimaryBaseEntity */
export abstract class FileBaseEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Tên file gốc khi upload' })
  @Column({ type: 'varchar', length: 500 })
  fileName: string;

  @ApiProperty({ description: 'URL file trên CDN/storage' })
  @Column({ type: 'text' })
  fileUrl: string;

  @ApiPropertyOptional({ description: 'MIME type (image/jpeg, application/pdf...)' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Kích thước file (bytes)' })
  @Column({ type: 'bigint', nullable: true })
  fileSize?: number;

  @ApiProperty({ description: 'Thứ tự hiển thị trong gallery' })
  @Column({ type: 'smallint', default: 0 })
  sortOrder: number;
}
