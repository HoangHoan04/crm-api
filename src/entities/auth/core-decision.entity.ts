import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** Bảng `core_decisions` — khóa chống lặp của các quyết định duyệt gửi từ Core. */
@Entity('core_decisions')
export class CoreDecisionEntity {
  @PrimaryColumn({ type: 'varchar', length: 200 }) id: string;
  @Column({ type: 'uuid' }) userId: string;
  @Column({ type: 'varchar', length: 100 }) target: string;
  @Column({ type: 'varchar', length: 10 }) action: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdDate: Date;
}
