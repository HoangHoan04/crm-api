import { Injectable, NotFoundException } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { scopeOf } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CallListItemRepo, CallListRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { SOFT_BLOCKS } from '../../privacy/privacy.rules';
import { MessagingService } from '../../privacy/services/messaging.service';
import { SubjectService } from '../../privacy/services/subject.service';
import { AddCallItemsDto, CallItemFilterDto, SaveCallListDto } from '../dto';

/** Danh sách gọi ra: lọc người từ chối và số không quảng cáo ngay khi thêm (NV-15). */
@Injectable()
export class CallListService {
  constructor(
    private readonly repo: CallListRepo,
    private readonly items: CallListItemRepo,
    private readonly subjects: SubjectService,
    private readonly messaging: MessagingService,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
  ) {}

  private async getOrFail(id: string) {
    const l = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!l) throw new NotFoundException(this.i18n.commonTranslate('call_list_not_found'));
    return l;
  }

  async create(user: UserDto, dto: SaveCallListDto) {
    const code = await this.numberSeries.next('callList');
    const r = await this.repo.insert({ ...dto, code, status: 'open', createdBy: user.id } as any);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: r.identifiers[0].id, code },
    };
  }

  async update(user: UserDto, id: string, dto: SaveCallListDto) {
    await this.getOrFail(id);
    await this.repo.update(id, { ...dto, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async close(user: UserDto, id: string) {
    await this.getOrFail(id);
    await this.repo.update(id, { status: 'closed', updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async list() {
    const data = await this.repo.query(
      `SELECT l.id, l.code, l.name, l.purpose, l.script, l.status, l."campaignId", l."createdDate",
              COUNT(i.id)::int AS total, COUNT(i.id) FILTER (WHERE i.status = 'pending')::int AS pending,
              COUNT(i.id) FILTER (WHERE i.status = 'done')::int AS done, COUNT(i.id) FILTER (WHERE i.status = 'blocked')::int AS blocked
         FROM call_lists l LEFT JOIN call_list_items i ON i."callListId" = l.id AND i."isDeleted" = false
        WHERE l."isDeleted" = false GROUP BY l.id ORDER BY l."createdDate" DESC LIMIT 200`,
    );
    return { data };
  }

  @DefTransaction()
  async addItems(user: UserDto, id: string, dto: AddCallItemsDto) {
    const list = await this.getOrFail(id);
    if (list.status !== 'open')
      throw new BusinessException(this.i18n.commonTranslate('call_list_closed'));
    const ids = new Set(dto.subjectIds ?? []);
    if (dto.subjectType === 'customer' && dto.customerGroupId) {
      const rows = await this.repo.query(
        `SELECT id FROM customers WHERE "customerGroupId" = $1 AND "isDeleted" = false AND "isActive" = true LIMIT 5000`,
        [dto.customerGroupId],
      );
      rows.forEach((r: any) => ids.add(r.id));
    }
    if (dto.subjectType === 'lead' && dto.leadScoreMin != null) {
      const rows = await this.repo.query(
        `SELECT id FROM leads WHERE score >= $1 AND "isDeleted" = false AND status IN ('new','contacted','qualified','nurturing') LIMIT 5000`,
        [dto.leadScoreMin],
      );
      rows.forEach((r: any) => ids.add(r.id));
    }
    const existing = new Set(
      (
        await this.items.find({
          where: { callListId: id, subjectType: dto.subjectType, isDeleted: false },
          select: { subjectId: true },
        })
      ).map(x => x.subjectId),
    );
    const assignees = dto.assigneeIds?.length
      ? dto.assigneeIds
      : user.employeeId
        ? [user.employeeId]
        : [null];
    let added = 0;
    const skipped: Record<string, number> = {};
    for (const sid of ids) {
      if (existing.has(sid)) {
        skipped.duplicate = (skipped.duplicate ?? 0) + 1;
        continue;
      }
      const s = await this.subjects.find(dto.subjectType, sid);
      if (!s?.phone) {
        skipped.no_address = (skipped.no_address ?? 0) + 1;
        continue;
      }
      const r = await this.messaging.evaluate(
        s,
        'call',
        list.purpose === 'sales' ? 'marketing' : 'service',
      );
      // Chặn tạm (ngoài giờ, đủ số lần) vẫn đưa vào danh sách; lúc bấm gọi sẽ kiểm lại.
      if (!r.allowed && !SOFT_BLOCKS.includes(r.reason!)) {
        skipped[r.reason!] = (skipped[r.reason!] ?? 0) + 1;
        continue;
      }
      await this.items.insert({
        callListId: id,
        subjectType: s.type,
        subjectId: s.id,
        displayName: s.name,
        phone: s.phone,
        assigneeEmployeeId: assignees[added % assignees.length],
        status: 'pending',
        createdBy: user.id,
      } as any);
      added++;
    }
    return { message: this.i18n.commonTranslate('call_items_added'), data: { added, skipped } };
  }

  async itemPagination(user: UserDto, id: string, body: PaginationDto<CallItemFilterDto>) {
    const { skip = 0, take = 20, where = {} as CallItemFilterDto } = body;
    const qb = this.items
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.assignee', 'e')
      .where('i."isDeleted" = false AND i."callListId" = :id', { id });
    if (where.status) qb.andWhere('i.status = :s', { s: where.status });
    const scope = await scopeOf(this.items.manager, user);
    if (where.mine && user.employeeId)
      qb.andWhere('i."assigneeEmployeeId" = :me', { me: user.employeeId });
    else if (!scope.all)
      qb.andWhere('i."assigneeEmployeeId" IN (:...ids)', { ids: scope.employeeIds });
    const [data, total] = await qb
      .orderBy('i.nextAttemptAt', 'ASC', 'NULLS FIRST')
      .addOrderBy('i.createdDate', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
