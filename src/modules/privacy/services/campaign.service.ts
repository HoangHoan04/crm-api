import { getRoleCodes } from '~/common/helpers/role.helper';
import { Injectable, NotFoundException } from '@nestjs/common';
import { BusinessException } from '~/common/systems/exceptions';
import { DefTransaction } from '~/common/core/decorator';
import { PaginationDto, UserDto } from '~/dto';
import { CampaignMemberRepo, CampaignRepo, CustomerRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { AddMembersDto, CampaignFilterDto, MemberFilterDto, SaveCampaignDto } from '../dto';
import { SOFT_BLOCKS } from '../privacy.rules';
import { ConsentService } from './consent.service';
import { MessagingService } from './messaging.service';
import { SubjectService } from './subject.service';

@Injectable()
export class CampaignService {
  constructor(
    private readonly repo: CampaignRepo,
    private readonly members: CampaignMemberRepo,
    private readonly customers: CustomerRepo,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly messaging: MessagingService,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  private async getOrFail(id: string) {
    const c = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { ownerEmployee: true },
    });
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('campaign_not_found'));
    return c;
  }

  async create(user: UserDto, dto: SaveCampaignDto) {
    if (!user.employeeId) this.err('employee_required');
    const code = await this.numberSeries.next('campaign');
    const c = await this.repo.save(
      this.repo.create({
        ...dto,
        code,
        purpose: 'marketing',
        status: 'draft',
        ownerEmployeeId: user.employeeId,
        createdBy: user.id,
      }),
    );
    return { message: this.i18n.commonTranslate('create_success'), data: { id: c.id, code } };
  }

  async update(user: UserDto, id: string, dto: SaveCampaignDto) {
    const c = await this.getOrFail(id);
    if (c.status !== 'draft') this.err('campaign_not_draft');
    await this.repo.update(id, { ...dto, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Thêm người nhận. Người đã rút đồng ý kênh này không được thêm vào (QT-10). */
  @DefTransaction()
  async addMembers(user: UserDto, id: string, dto: AddMembersDto) {
    const c = await this.getOrFail(id);
    if (['completed', 'cancelled'].includes(c.status)) this.err('campaign_closed');
    let ids = dto.subjectIds ?? [];
    if (dto.customerGroupId && dto.subjectType === 'customer') {
      const rows = await this.customers.find({
        where: { customerGroupId: dto.customerGroupId, isDeleted: false, isActive: true },
        select: { id: true },
      });
      ids = [...new Set([...ids, ...rows.map(r => r.id)])];
    }
    let added = 0;
    const skipped: Record<string, number> = {};
    const skip = (k: string) => (skipped[k] = (skipped[k] ?? 0) + 1);
    for (const sid of ids) {
      const s = await this.subjects.find(dto.subjectType, sid);
      if (!s) {
        skip('not_found');
        continue;
      }
      const st = await this.consents.status(s.type, s.id, c.channel, 'marketing');
      if (st === 'revoked') {
        skip('revoked');
        continue;
      }
      if (dto.onlyConsented && st !== 'granted') {
        skip('no_consent');
        continue;
      }
      const exists = await this.members.findOne({
        where: { campaignId: id, subjectType: s.type, subjectId: s.id, isDeleted: false },
      });
      if (exists) {
        skip('duplicate');
        continue;
      }
      await this.members.insert({
        campaignId: id,
        subjectType: s.type,
        subjectId: s.id,
        displayName: s.name,
        status: 'pending',
        createdBy: user.id,
      } as any);
      added++;
    }
    return {
      message: this.i18n.commonTranslate('campaign_members_added'),
      data: { added, skipped },
    };
  }

  async removeMember(user: UserDto, id: string, memberId: string) {
    await this.members.update(
      { id: memberId, campaignId: id, status: 'pending' },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  /**
   * Gửi cho những người còn chờ. Mỗi người đều qua cổng kiểm tra; người bị chặn tạm (ngoài giờ, đủ số lần)
   * vẫn để chờ cho lần chạy sau, người bị chặn hẳn ghi lý do.
   */
  async run(user: UserDto, id: string) {
    const c = await this.getOrFail(id);
    if (['completed', 'cancelled'].includes(c.status)) this.err('campaign_closed');
    if (
      c.endDate &&
      c.endDate <
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
    )
      this.err('campaign_ended');
    if (Number(c.budget) > 0 && !c.approvedAt) this.err('campaign_not_approved');
    if (c.status === 'draft') await this.repo.update(id, { status: 'running', updatedBy: user.id });
    const pending = await this.members.find({
      where: { campaignId: id, status: 'pending', isDeleted: false },
    });
    const result = { sent: 0, waiting: 0, blocked: {} as Record<string, number> };
    for (const m of pending) {
      const s = await this.subjects.find(m.subjectType, m.subjectId);
      if (!s) {
        await this.members.update(m.id, { status: 'blocked', blockReason: 'not_found' });
        continue;
      }
      const r = await this.messaging.sendTo(user, s, c.channel, c.purpose, c.messageBody, {
        campaignId: c.id,
        subject: c.name,
      });
      if (r.allowed) {
        await this.members.update(m.id, {
          status: 'sent',
          sentAt: new Date(),
          blockReason: null as any,
          updatedBy: user.id,
        });
        result.sent++;
      } else if (SOFT_BLOCKS.includes(r.reason!)) {
        await this.members.update(m.id, { blockReason: r.reason, updatedBy: user.id });
        result.waiting++;
      } else {
        await this.members.update(m.id, {
          status: r.reason === 'revoked' ? 'opted_out' : 'blocked',
          blockReason: r.reason,
          updatedBy: user.id,
        });
        result.blocked[r.reason!] = (result.blocked[r.reason!] ?? 0) + 1;
      }
    }
    return { message: this.i18n.commonTranslate('campaign_ran'), data: result };
  }

  /** Duyệt ngân sách và nội dung (NV-01); người lập không tự duyệt (QT-56). */
  async approve(user: UserDto, id: string) {
    const c = await this.getOrFail(id);
    if (c.approvedAt) this.err('campaign_already_approved');
    if (c.createdBy === user.id) this.err('self_approval_forbidden');
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!user.isAdmin && !['GIAM_DOC', 'GD_KINH_DOANH'].some(r => roles.has(r)))
      this.err('campaign_approver_only');
    await this.repo.update(id, {
      approvedAt: new Date(),
      approvedByName: user.name,
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Ghi chi phí thực tế để tính ROI và chi phí có một khách (QT-11). */
  async recordCost(user: UserDto, id: string, actualCost: number) {
    await this.getOrFail(id);
    await this.repo.update(id, { actualCost, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async setStatus(user: UserDto, id: string, status: 'completed' | 'cancelled') {
    const c = await this.getOrFail(id);
    if (['completed', 'cancelled'].includes(c.status)) this.err('campaign_closed');
    await this.repo.update(id, { status, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async stats(id: string) {
    const rows: { status: string; n: number }[] = await this.members.query(
      `SELECT status, COUNT(*)::int AS n FROM campaign_members WHERE "campaignId" = $1 AND "isDeleted" = false GROUP BY status`,
      [id],
    );
    const by = Object.fromEntries(rows.map(r => [r.status, r.n]));
    return {
      pending: by.pending ?? 0,
      sent: by.sent ?? 0,
      blocked: by.blocked ?? 0,
      optedOut: by.opted_out ?? 0,
      total: rows.reduce((s, r) => s + r.n, 0),
    };
  }

  async findOne(id: string) {
    const c = await this.getOrFail(id);
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: { ...c, stats: await this.stats(id) },
    };
  }

  async pagination(body: PaginationDto<CampaignFilterDto>) {
    const { skip = 0, take = 20, where = {} as CampaignFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.ownerEmployee', 'o')
      .where('c."isDeleted" = false');
    if (where.status) qb.andWhere('c.status = :st', { st: where.status });
    if (where.keyword)
      qb.andWhere('(c.code ILIKE :kw OR c.name ILIKE :kw)', { kw: `%${where.keyword}%` });
    const [rows, total] = await qb
      .orderBy('c.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    const data = await Promise.all(rows.map(async r => ({ ...r, stats: await this.stats(r.id) })));
    return { data, total };
  }

  async memberPagination(id: string, body: PaginationDto<MemberFilterDto>) {
    const { skip = 0, take = 50, where = {} as MemberFilterDto } = body;
    const qb = this.members
      .createQueryBuilder('m')
      .where('m."isDeleted" = false AND m."campaignId" = :id', { id });
    if (where.status) qb.andWhere('m.status = :st', { st: where.status });
    const [data, total] = await qb
      .orderBy('m.createdDate', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
