import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Generated, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { ProductEntity } from './product.entity';

/** Bảng `outbox_events` — sự kiện chờ gửi sang Kho vận, ghi cùng giao dịch với nghiệp vụ nên không mất. */
@Entity('outbox_events')
@Index('ix_outbox_events_waiting', ['status', 'nextAttemptAt', 'sequence'])
@Index('ix_outbox_events_key', ['type', 'key'])
export class OutboxEventEntity extends PrimaryBaseEntity {
  @ApiProperty({ description: 'Tăng dần, để bên nhận biết bản nào mới hơn' })
  @Column({ type: 'bigint' })
  @Generated('increment')
  sequence: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) type: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) key: string;
  @ApiProperty() @Column({ type: 'jsonb' }) data: any;
  @ApiProperty({ enum: ['waiting', 'done'] })
  @Column({ type: 'varchar', length: 10, default: 'waiting' })
  status: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) attempts: number;
  @ApiProperty()
  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 1000, nullable: true })
  lastError?: string | null;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) doneAt?: Date;
}

/** Bảng `inbox_events` — sự kiện nhận từ Kho vận. `id` là mã sự kiện bên gửi, dùng để chống trùng. */
@Entity('inbox_events')
@Index('ix_inbox_events_key', ['key', 'sequence'])
@Index('ix_inbox_events_status', ['status', 'nextAttemptAt'])
export class InboxEventEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'bigint' }) sequence: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) type: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) key: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) occurredAt: Date;
  @ApiProperty() @Column({ type: 'jsonb', nullable: true }) data: any;
  @ApiProperty({ enum: ['failed', 'done', 'skipped'] })
  @Column({ type: 'varchar', length: 10, default: 'failed' })
  status: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) attempts: number;
  @ApiProperty()
  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 1000, nullable: true })
  lastError?: string | null;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) doneAt?: Date;
}

/** Bảng `stock_availability` — tồn bán được theo kho, bản sao từ Kho vận, chỉ đọc. */
@Entity('stock_availability')
@Index('ux_stock_availability', ['productId', 'warehouseCode'], { unique: true })
export class StockAvailabilityEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) warehouseCode: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) warehouseName: string;
  @ApiProperty({ description: 'Tồn bán được, theo đơn vị cơ bản' })
  @Column({ type: 'numeric', precision: 18, scale: 6, default: 0 })
  available: number;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}
