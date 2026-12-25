import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

// ===================== NV-16: Tiếp thị tự động =====================

export interface AutomationTrigger {
  type: string;
  days?: number;
  leadSourceId?: string;
}
export interface AutomationCondition {
  type: string;
  value?: string | number;
}
export interface AutomationStep {
  type: 'wait' | 'send' | 'task' | 'score' | 'points' | 'exit';
  onlyIf?: 'always' | 'clicked_last' | 'not_clicked_last';
  days?: number;
  hours?: number;
  channel?: string;
  subject?: string;
  body?: string;
  abTestId?: string;
  delta?: number;
}

/** Bảng `automation_scenarios` — Kịch bản tiếp thị; nội dung nằm ở phiên bản. */
@Entity('automation_scenarios')
@Index('ux_automation_scenarios_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class AutomationScenarioEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 1000, nullable: true })
  description?: string;
  @ApiProperty({ enum: ['draft', 'active', 'paused', 'archived'] })
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;
  @ApiPropertyOptional({ description: 'Phiên bản đang nhận người mới' })
  @Column({ type: 'uuid', nullable: true })
  activeVersionId?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) activatedAt?: Date;
}

/** Bảng `automation_versions` — Phiên bản kịch bản; đã phát hành thì không sửa (QT-92). */
@Entity('automation_versions')
@Index('ux_automation_versions', ['scenarioId', 'versionNo'], { unique: true })
export class AutomationVersionEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) scenarioId: string;
  @ApiProperty() @Column({ type: 'int' }) versionNo: number;
  @ApiProperty() @Column({ type: 'jsonb' }) trigger: AutomationTrigger;
  @ApiProperty()
  @Column({ type: 'jsonb', default: () => "'[]'" })
  conditions: AutomationCondition[];
  @ApiProperty({ description: 'Bắt buộc có ít nhất một điều kiện thoát (QT-89)' })
  @Column({ type: 'jsonb', default: () => "'[]'" })
  exitConditions: AutomationCondition[];
  @ApiProperty() @Column({ type: 'jsonb', default: () => "'[]'" }) steps: AutomationStep[];
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) publishedAt?: Date;
}

/** Bảng `automation_enrollments` — Người đang đi trong kịch bản. */
@Entity('automation_enrollments')
@Index('ux_automation_enrollments_running', ['scenarioId', 'subjectType', 'subjectId'], {
  unique: true,
  where: `"isDeleted" = false AND "status" = 'running'`,
})
@Index('ix_automation_enrollments_next', ['status', 'nextRunAt'])
@Index('ix_automation_enrollments_ref', ['scenarioId', 'triggerRef'])
@Check(`"status" IN ('running','completed','exited')`)
export class AutomationEnrollmentEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) scenarioId: string;
  @ApiProperty() @Column({ type: 'uuid' }) versionId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) subjectType: string;
  @ApiProperty() @Column({ type: 'uuid' }) subjectId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) displayName: string;
  @ApiProperty({ description: 'Sự kiện đã kích hoạt, để không vào lại vì cùng một sự kiện' })
  @Column({ type: 'varchar', length: 100 })
  triggerRef: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'running' }) status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 50, nullable: true })
  exitReason?: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) stepIndex: number;
  @ApiProperty() @Column({ type: 'timestamptz' }) enrolledAt: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) nextRunAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) finishedAt?: Date;
  @ApiPropertyOptional({ description: 'Tin gửi gần nhất, để biết khách có bấm không' })
  @Column({ type: 'uuid', nullable: true })
  lastMessageId?: string;
  @ManyToOne(() => AutomationScenarioEntity)
  @JoinColumn({ name: 'scenarioId' })
  scenario?: AutomationScenarioEntity;
}

/** Bảng `automation_step_logs` — Từng bước đã chạy, chỉ ghi thêm. */
@Entity('automation_step_logs')
@Index('ix_automation_step_logs', ['enrollmentId', 'createdDate'])
export class AutomationStepLogEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) enrollmentId: string;
  @ApiProperty() @Column({ type: 'int' }) stepIndex: number;
  @ApiProperty() @Column({ type: 'varchar', length: 20 }) action: string;
  @ApiProperty({ description: 'done | skipped | blocked | waiting | exited' })
  @Column({ type: 'varchar', length: 20 })
  result: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) detail?: string;
}

/** Bảng `ab_tests` — So sánh hai mẫu tin; chỉ số và cỡ mẫu chốt trước khi chạy (QT-93). */
@Entity('ab_tests')
export class AbTestEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty({ enum: ['click_rate', 'conversion_rate'] })
  @Column({ type: 'varchar', length: 20 })
  metric: string;
  @ApiProperty({ description: 'Số người mỗi mẫu phải đạt trước khi xem kết quả' })
  @Column({ type: 'int' })
  sampleSize: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  subjectA?: string;
  @ApiProperty() @Column({ type: 'text' }) bodyA: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  subjectB?: string;
  @ApiProperty() @Column({ type: 'text' }) bodyB: string;
  @ApiProperty({ enum: ['running', 'concluded'] })
  @Column({ type: 'varchar', length: 20, default: 'running' })
  status: string;
  @ApiPropertyOptional({ description: 'A | B | none (không khác biệt rõ)' })
  @Column({ type: 'varchar', length: 10, nullable: true })
  winner?: string;
  @ApiPropertyOptional() @Column({ type: 'jsonb', nullable: true }) result?: Record<string, any>;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) concludedAt?: Date;
}

/** Bảng `attribution_settings` — Cách ghi công của từng năm, chọn một lần và giữ nguyên (QT-94). */
@Entity('attribution_settings')
@Index('ux_attribution_settings_year', ['year'], { unique: true, where: '"isDeleted" = false' })
export class AttributionSettingEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'int' }) year: number;
  @ApiProperty({ enum: ['first', 'last', 'even'] })
  @Column({ type: 'varchar', length: 10 })
  model: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) chosenByName: string;
}
