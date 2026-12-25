import { Injectable, NotFoundException } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { AutomationVersionEntity } from '~/entities';
import {
  AutomationEnrollmentRepo,
  AutomationScenarioRepo,
  AutomationStepLogRepo,
  AutomationVersionRepo,
} from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { validateVersion } from '../automation.rules';
import { EnrollmentFilterDto, SaveScenarioDto } from '../dto';

/**
 * Kịch bản và phiên bản (QT-92). Bản nháp sửa tự do; đã phát hành thì bất biến, lần sửa sau thành phiên bản mới.
 * Người đang đi trong kịch bản tiếp tục theo phiên bản lúc họ vào.
 */
@Injectable()
export class ScenarioService {
  constructor(
    private readonly repo: AutomationScenarioRepo,
    private readonly versions: AutomationVersionRepo,
    private readonly enrollments: AutomationEnrollmentRepo,
    private readonly logs: AutomationStepLogRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  async getOrFail(id: string) {
    const s = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('automation_not_found'));
    return s;
  }

  private latest(scenarioId: string): Promise<AutomationVersionEntity | null> {
    return this.versions.findOne({ where: { scenarioId }, order: { versionNo: 'DESC' } });
  }

  @DefTransaction()
  async create(user: UserDto, dto: SaveScenarioDto) {
    const { name, description, ...content } = dto;
    const s = await this.repo.save(
      this.repo.create({
        code: await this.numberSeries.next('automation'),
        name,
        description,
        status: 'draft',
        createdBy: user.id,
      }),
    );
    await this.versions.insert({
      ...content,
      scenarioId: s.id,
      versionNo: 1,
      createdBy: user.id,
    } as any);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: s.id, code: s.code },
    };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: SaveScenarioDto) {
    const s = await this.getOrFail(id);
    if (s.status === 'archived') this.err('automation_archived');
    const { name, description, ...content } = dto;
    await this.repo.update(id, { name, description, updatedBy: user.id });
    const v = (await this.latest(id))!;
    if (v.publishedAt)
      await this.versions.insert({
        ...content,
        scenarioId: id,
        versionNo: v.versionNo + 1,
        createdBy: user.id,
      } as any);
    else await this.versions.update(v.id!, { ...content, updatedBy: user.id } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Phát hành bản mới nhất và cho kịch bản chạy. */
  @DefTransaction()
  async publish(user: UserDto, id: string) {
    const s = await this.getOrFail(id);
    if (s.status === 'archived') this.err('automation_archived');
    const v = (await this.latest(id))!;
    const problem = validateVersion(v);
    if (problem) this.err(problem);
    const now = new Date();
    if (!v.publishedAt) await this.versions.update(v.id!, { publishedAt: now, updatedBy: user.id });
    await this.repo.update(id, {
      status: 'active',
      activeVersionId: v.id,
      // Chỉ nhận sự kiện từ lúc bật, không kéo cả dữ liệu cũ vào.
      activatedAt: s.status === 'active' ? s.activatedAt : now,
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async setStatus(user: UserDto, id: string, status: 'paused' | 'archived') {
    const s = await this.getOrFail(id);
    if (status === 'paused' && s.status !== 'active') this.err('automation_not_active');
    await this.repo.update(id, { status, updatedBy: user.id });
    if (status === 'archived')
      await this.enrollments.update(
        { scenarioId: id, status: 'running', isDeleted: false },
        { status: 'exited', exitReason: 'archived', finishedAt: new Date() },
      );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async list() {
    const data = await this.repo.query(
      `SELECT s.id, s.code, s.name, s.description, s.status, s."activatedAt", v."versionNo", v.trigger,
              COUNT(e.id)::int AS enrolled, COUNT(e.id) FILTER (WHERE e.status = 'running')::int AS running,
              COUNT(e.id) FILTER (WHERE e.status = 'completed')::int AS completed, COUNT(e.id) FILTER (WHERE e.status = 'exited')::int AS exited,
              COUNT(e.id) FILTER (WHERE e."exitReason" IN ('purchased','converted'))::int AS converted
         FROM automation_scenarios s
         LEFT JOIN LATERAL (SELECT * FROM automation_versions x WHERE x."scenarioId" = s.id ORDER BY x."versionNo" DESC LIMIT 1) v ON true
         LEFT JOIN automation_enrollments e ON e."scenarioId" = s.id AND e."isDeleted" = false
        WHERE s."isDeleted" = false GROUP BY s.id, v."versionNo", v.trigger ORDER BY s."createdDate" DESC`,
    );
    return { data };
  }

  async findOne(id: string) {
    const s = await this.getOrFail(id);
    const versions = await this.versions.find({
      where: { scenarioId: id },
      order: { versionNo: 'DESC' },
    });
    return { data: { ...s, current: versions[0], versions } };
  }

  async enrollmentPagination(id: string, body: PaginationDto<EnrollmentFilterDto>) {
    const { skip = 0, take = 20, where = {} as EnrollmentFilterDto } = body;
    const [data, total] = await this.enrollments.findAndCount({
      where: {
        scenarioId: id,
        isDeleted: false,
        ...(where.status ? { status: where.status } : {}),
      },
      order: { enrolledAt: 'DESC' },
      skip,
      take,
    });
    return { data, total };
  }

  async enrollmentLog(enrollmentId: string) {
    return {
      data: await this.logs.find({ where: { enrollmentId }, order: { createdDate: 'ASC' } }),
    };
  }
}
