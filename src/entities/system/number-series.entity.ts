import { ApiProperty } from '@nestjs/swagger';
import { Check, Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Bảng `number_series` — Bộ đánh số chứng từ theo loại và kỳ (ví dụ TN2612-00001). */
@Entity('number_series')
@Index('ux_number_series_doc_type_period', ['docType', 'periodKey'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"nextNumber" > 0`)
export class NumberSeriesEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) docType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) prefix: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) periodKey: string;
  @ApiProperty() @Column({ type: 'int', default: 1 }) nextNumber: number;
  @ApiProperty() @Column({ type: 'int', default: 5 }) padding: number;
}
