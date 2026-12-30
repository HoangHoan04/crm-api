import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { CRM_ROLES, getRoleCodes } from '~/common/helpers/role.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { ContactEntity, CustomerEntity } from '~/entities';
import { CustomerMergeRequestRepo, CustomerRepo } from '~/repositories';
import { WmsLinkService } from '../wms/services/wms-link.service';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { CreateMergeRequestDto, DecideMergeDto, MergeFilterDto } from './dto';

const APPROVERS = [CRM_ROLES.TEAM_LEAD, CRM_ROLES.SALES_DIRECTOR, CRM_ROLES.DIRECTOR];

/** Cột trỏ tới khách hàng mà chuyển thẳng được. */
const PLAIN_REFS: [table: string, column: string][] = [
  ['activities', 'customerId'],
  ['calls', 'customerId'],
  ['collection_notes', 'customerId'],
  ['contacts', 'customerId'],
  ['contracts', 'customerId'],
  ['distributor_bonuses', 'distributorId'],
  ['distributor_orders', 'distributorId'],
  ['distributor_orders', 'outletId'],
  ['distributor_outlets', 'distributorId'],
  ['distributor_outlets', 'outletId'],
  ['distributor_profiles', 'parentDistributorId'],
  ['distributor_stock_moves', 'distributorId'],
  ['customers', 'parentCustomerId'],
  ['inbox_conversations', 'customerId'],
  ['invoices', 'customerId'],
  ['customer_tier_logs', 'customerId'],
  ['recurring_orders', 'customerId'],
  ['leads', 'convertedCustomerId'],
  ['leads', 'matchedCustomerId'],
  ['loyalty_ledger', 'customerId'],
  ['marketplace_orders', 'customerId'],
  ['marketplace_shops', 'defaultCustomerId'],
  ['opportunities', 'customerId'],
  ['payments', 'customerId'],
  ['pos_profiles', 'walkInCustomerId'],
  ['pos_sales', 'customerId'],
  ['price_lists', 'customerId'],
  ['quotations', 'customerId'],
  ['sales_orders', 'customerId'],
  ['sales_returns', 'customerId'],
  ['tickets', 'customerId'],
  ['users', 'customerId'],
  ['visits', 'customerId'],
  ['warranties', 'customerId'],
];

/** Bảng có khóa duy nhất theo khách: dòng nào hồ sơ giữ lại đã có thì bỏ dòng của hồ sơ bị gộp. */
const KEYED_REFS: [table: string, column: string, keys: string[]][] = [
  ['customer_credits', 'customerId', ['effectiveFrom']],
  ['customer_rfm', 'customerId', ['runId']],
  ['route_stops', 'customerId', ['routeId']],
  ['nps_invites', 'customerId', ['surveyId']],
  ['purchase_forecasts', 'customerId', ['productId']],
  ['distributor_profiles', 'customerId', []],
];

/** Bảng trỏ theo chủ thể dữ liệu (subjectType = 'customer'). */
const SUBJECT_REFS: [table: string, keys: string[] | null][] = [
  ['consents', ['channel', 'purpose']],
  ['campaign_members', ['campaignId']],
  ['call_list_items', ['callListId']],
  ['automation_enrollments', ['scenarioId']],
  ['message_logs', null],
  ['data_subject_requests', null],
  ['calls', null],
];

/** Ô trống của hồ sơ giữ lại được lấy từ hồ sơ bị gộp. */
const FILL_FIELDS: (keyof CustomerEntity)[] = [
  'openFrom',
  'openTo',
  'taxCode',
  'phone',
  'phoneNormalized',
  'email',
  'customerGroupId',
  'territoryId',
  'leadSourceId',
] as any;

/** QT-20: gộp hồ sơ trùng. Có đề nghị, có người khác duyệt, lưu nguyên hai hồ sơ gốc. */
@Injectable()
export class CustomerMergeService {
  constructor(
    private readonly repo: CustomerMergeRequestRepo,
    private readonly customers: CustomerRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLog: ActionLogService,
    private readonly wms: WmsLinkService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  private async pair(targetId: string, sourceId: string) {
    if (targetId === sourceId) this.err('merge_same_customer');
    const rows = await this.customers.find({
      where: { id: In([targetId, sourceId]), isDeleted: false },
    });
    if (rows.length !== 2)
      throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    return {
      target: rows.find(r => r.id === targetId)!,
      source: rows.find(r => r.id === sourceId)!,
    };
  }

  async request(user: UserDto, dto: CreateMergeRequestDto) {
    await this.pair(dto.targetCustomerId, dto.sourceCustomerId);
    const open = await this.repo.count({
      where: [
        { sourceCustomerId: dto.sourceCustomerId, status: 'pending', isDeleted: false },
        { targetCustomerId: dto.sourceCustomerId, status: 'pending', isDeleted: false },
      ],
    });
    if (open) this.err('merge_already_requested');
    await this.repo.insert({
      ...dto,
      status: 'pending',
      requestedByName: user.name ?? user.username,
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async pagination(body: PaginationDto<MergeFilterDto>) {
    const { skip = 0, take = 20, where = {} as MergeFilterDto } = body;
    const [rows, total] = await this.repo.findAndCount({
      where: { isDeleted: false, ...(where.status ? { status: where.status } : {}) },
      order: { createdDate: 'DESC' },
      skip,
      take,
    });
    const ids = [...new Set(rows.flatMap(r => [r.targetCustomerId, r.sourceCustomerId]))];
    const cs = ids.length ? await this.customers.find({ where: { id: In(ids) } }) : [];
    const brief = (id: string) => {
      const c = cs.find(x => x.id === id);
      return (
        c && {
          id: c.id,
          code: c.code,
          name: c.name,
          taxCode: c.taxCode,
          phone: c.phone,
          email: c.email,
        }
      );
    };
    const data = rows.map(({ snapshot: _s, ...r }) => ({
      ...r,
      target: brief(r.targetCustomerId),
      source: brief(r.sourceCustomerId),
    }));
    return { data, total };
  }

  @DefTransaction()
  async decide(user: UserDto, id: string, dto: DecideMergeDto) {
    const r = await this.repo.findOne({
      where: { id, isDeleted: false },
      lock: { mode: 'pessimistic_write' },
    });
    if (!r) throw new NotFoundException();
    if (r.status !== 'pending') this.err('merge_already_decided');
    if (!user.isAdmin) {
      const roles = await getRoleCodes(this.repo.manager, user.id);
      if (!APPROVERS.some(c => roles.has(c))) this.err('merge_approver_only');
    }
    if (r.createdBy === user.id) this.err('self_approval_forbidden');
    const decided = {
      decidedByName: user.name ?? user.username,
      decidedAt: new Date(),
      decisionNote: dto.note,
      updatedBy: user.id,
    };
    if (!dto.approve) {
      await this.repo.update(id, { ...decided, status: 'rejected' });
      return { message: this.i18n.commonTranslate('update_success') };
    }
    const { target, source } = await this.pair(r.targetCustomerId, r.sourceCustomerId);
    const contacts = await this.repo.manager.find(ContactEntity, {
      where: { customerId: In([target.id, source.id]), isDeleted: false },
    });
    const moved = await this.move(user, target, source);
    await this.repo.update(id, {
      ...decided,
      status: 'approved',
      snapshot: { target, source, contacts },
      moved,
    } as any);
    await this.actionLog.create({
      entityId: target.id,
      entityType: 'CustomerEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `Gộp hồ sơ ${source.code} vào ${target.code}: ${r.reason}`,
      dataBefore: JSON.stringify({ target, source }),
      dataAfter: JSON.stringify({ moved }),
    } as any);
    return { message: this.i18n.commonTranslate('update_success'), data: { moved } };
  }

  private async move(user: UserDto, target: CustomerEntity, source: CustomerEntity) {
    const m = this.repo.manager;
    const both = [target.id, source.id];
    const moved: Record<string, number> = {};
    const count = (table: string, res: any) => {
      const n = Array.isArray(res) ? Number(res[1] ?? 0) : 0;
      if (n) moved[table] = (moved[table] ?? 0) + n;
    };
    const [{ n: profiles }] = await m.query(
      `SELECT COUNT(*)::int AS n FROM distributor_profiles WHERE "customerId" = ANY($1::uuid[]) AND "isDeleted" = false`,
      [both],
    );
    if (profiles === 2) this.err('merge_two_distributors');

    // Mỗi khách một liên hệ chính: giữ liên hệ chính của hồ sơ giữ lại.
    await m.query(
      `UPDATE contacts SET "isPrimary" = false WHERE "customerId" = $2 AND "isPrimary" = true
         AND EXISTS (SELECT 1 FROM contacts x WHERE x."customerId" = $1 AND x."isPrimary" = true AND x."isDeleted" = false)`,
      both,
    );
    for (const [table, col] of PLAIN_REFS)
      count(table, await m.query(`UPDATE ${table} SET "${col}" = $1 WHERE "${col}" = $2`, both));

    const dropDuplicates = (table: string, col: string, keys: string[], extra: string) =>
      m.query(
        `UPDATE ${table} s SET "isDeleted" = true, "deletedAt" = now(), "deletedBy" = $3
          WHERE s."${col}" = $2 AND s."isDeleted" = false ${extra.replace(/@/g, 's')}
            AND EXISTS (SELECT 1 FROM ${table} t WHERE t."${col}" = $1 AND t."isDeleted" = false ${extra.replace(/@/g, 't')}
                          ${keys.map(k => `AND t."${k}" = s."${k}"`).join(' ')})`,
        [...both, user.id],
      );
    for (const [table, col, keys] of KEYED_REFS) {
      if (keys.length) await dropDuplicates(table, col, keys, '');
      count(table, await m.query(`UPDATE ${table} SET "${col}" = $1 WHERE "${col}" = $2`, both));
    }

    // Một trong hai hồ sơ đã rút đồng ý thì hồ sơ gộp cũng là đã rút (không tự bật lại quảng cáo).
    await m.query(
      `UPDATE consents t SET status = 'revoked', "revokedAt" = COALESCE(s."revokedAt", now())
         FROM consents s
        WHERE t."subjectType" = 'customer' AND s."subjectType" = 'customer' AND t."subjectId" = $1 AND s."subjectId" = $2
          AND t.channel = s.channel AND t.purpose = s.purpose AND s.status = 'revoked' AND t.status = 'granted'
          AND t."isDeleted" = false AND s."isDeleted" = false`,
      both,
    );
    for (const [table, keys] of SUBJECT_REFS) {
      if (keys) await dropDuplicates(table, 'subjectId', keys, `AND @."subjectType" = 'customer'`);
      count(
        table,
        await m.query(
          `UPDATE ${table} SET "subjectId" = $1 WHERE "subjectId" = $2 AND "subjectType" = 'customer'`,
          both,
        ),
      );
    }
    // Hồ sơ giữ lại không thể là cha của chính nó.
    await m.query(
      `UPDATE customers SET "parentCustomerId" = NULL WHERE id = $1 AND "parentCustomerId" = $1`,
      [target.id],
    );
    await m.query(
      `UPDATE distributor_profiles SET "parentDistributorId" = NULL WHERE "customerId" = $1 AND "parentDistributorId" = $1`,
      [target.id],
    );

    await this.customers.update(source.id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      mergedIntoId: target.id,
      updatedBy: user.id,
    });
    const fill: Partial<CustomerEntity> = {};
    for (const f of FILL_FIELDS)
      if ((target[f] == null || target[f] === '') && source[f] != null)
        (fill as any)[f] = source[f];
    if (target.channelRole === 'direct' && source.channelRole !== 'direct')
      fill.channelRole = source.channelRole;
    if (Object.keys(fill).length)
      await this.customers.update(target.id, { ...fill, updatedBy: user.id });
    await this.wms.customerSaved(both as string[]);
    return moved;
  }
}
