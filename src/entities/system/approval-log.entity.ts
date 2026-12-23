import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Bảng `approval_logs` — Lịch sử gửi duyệt/duyệt/từ chối của mọi chứng từ. */
@Entity('approval_logs')
@Index('ix_approval_logs_doc', ['docType', 'docId'])
@Check(`"action" IN ('submit','approve','reject','recall','cancel','release')`)
export class ApprovalLogEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) docType: string;
  @ApiProperty() @Column({ type: 'uuid' }) docId: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) stepNo: number;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) action: string;
  @ApiProperty() @Column({ type: 'uuid' }) actorId: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  actorName?: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) actedAt: Date;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) comment?: string;
}
