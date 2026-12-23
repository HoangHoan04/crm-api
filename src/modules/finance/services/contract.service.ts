import { Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { applyScope, inScope } from '~/common/helpers/scope.helper';
import { PaginationDto, UserDto } from '~/dto';
import { ContractRepo, QuotationRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { ActivityService } from '../../engagement/services/activity.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { ContractFilterDto, SaveContractDto, SignContractDto } from '../dto';
import { FinanceBase, vnDate } from './finance-base';

const FLOW: Record<string, string[]> = {
  draft: ['legal_review', 'signed'],
  legal_review: ['draft', 'signed'],
  signed: ['terminated', 'expired'],
  expired: [],
  terminated: [],
};

/** Hợp đồng (NV-06): lập từ báo giá, rà pháp lý, ký; hợp đồng khung có nhiều đơn; nhắc gia hạn trước 60 và 30 ngày (NV-10). */
@Injectable()
export class ContractService extends FinanceBase {
  constructor(
    private readonly repo: ContractRepo,
    private readonly quotations: QuotationRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly activities: ActivityService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  private async getOrFail(id: string, user?: UserDto) {
    const c = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { customer: true, ownerEmployee: true, paymentTerm: true },
    });
    if (!c || (user && !(await inScope(this.repo.manager, user, c.ownerEmployeeId))))
      throw new NotFoundException(this.i18n.commonTranslate('contract_not_found'));
    return c;
  }

  async create(user: UserDto, dto: SaveContractDto) {
    if (!user.employeeId) this.err('employee_required');
    let value = dto.contractValue ?? 0;
    let opportunityId = dto.opportunityId;
    if (dto.quotationId) {
      const q = await this.quotations.findOne({ where: { id: dto.quotationId, isDeleted: false } });
      if (!q || q.customerId !== dto.customerId) this.err('contract_quotation_mismatch');
      if (q.status !== 'accepted') this.err('contract_quotation_not_accepted');
      value = dto.contractValue ?? Number(q.grandTotal);
      opportunityId = opportunityId ?? q.opportunityId;
    }
    if (dto.startDate && dto.endDate && dto.endDate < dto.startDate) this.err('date_range_invalid');
    const code = await this.numberSeries.next('contract');
    const c = await this.repo.save(
      this.repo.create({
        ...dto,
        opportunityId,
        contractValue: value,
        code,
        status: 'draft',
        ownerEmployeeId: user.employeeId,
        createdBy: user.id,
      }),
    );
    await this.log(user, 'ContractEntity', c.id, `Lập hợp đồng ${code}`);
    return { message: this.i18n.commonTranslate('create_success'), data: { id: c.id, code } };
  }

  async update(user: UserDto, id: string, dto: SaveContractDto) {
    const c = await this.getOrFail(id, user);
    if (!['draft', 'legal_review'].includes(c.status)) this.err('contract_locked');
    await this.repo.update(id, { ...dto, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  private async move(
    user: UserDto,
    id: string,
    to: string,
    patch: Record<string, any> = {},
    note?: string,
  ) {
    const c = await this.getOrFail(id, user);
    if (!FLOW[c.status]?.includes(to)) this.err('contract_bad_status');
    await this.repo.update(id, { status: to, ...patch, updatedBy: user.id });
    await this.log(user, 'ContractEntity', id, `${note ?? to}: ${c.code}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  review(user: UserDto, id: string) {
    return this.move(user, id, 'legal_review', {}, 'Chuyển rà pháp lý');
  }
  sign(user: UserDto, id: string, dto: SignContractDto) {
    return this.move(
      user,
      id,
      'signed',
      { signedDate: dto.signedDate, contractNo: dto.contractNo },
      'Đã ký',
    );
  }
  terminate(user: UserDto, id: string, reason: string) {
    return this.move(user, id, 'terminated', { terminateReason: reason }, 'Chấm dứt');
  }

  /** Gia hạn: tạo hợp đồng nháp mới nối tiếp. */
  async renew(user: UserDto, id: string) {
    const c = await this.getOrFail(id, user);
    if (!['signed', 'expired'].includes(c.status)) this.err('contract_bad_status');
    const code = await this.numberSeries.next('contract');
    const start = c.endDate
      ? new Date(Date.parse(c.endDate) + 86_400_000).toISOString().slice(0, 10)
      : vnDate();
    const len =
      c.startDate && c.endDate ? Date.parse(c.endDate) - Date.parse(c.startDate) : 365 * 86_400_000;
    const n = await this.repo.save(
      this.repo.create({
        code,
        customerId: c.customerId,
        contractType: c.contractType,
        title: `${c.title} (gia hạn)`,
        contractValue: c.contractValue,
        startDate: start,
        endDate: new Date(Date.parse(start) + len).toISOString().slice(0, 10),
        paymentTermId: c.paymentTermId,
        ownerEmployeeId: c.ownerEmployeeId,
        renewedFromId: c.id,
        status: 'draft',
        createdBy: user.id,
      }),
    );
    return { message: this.i18n.commonTranslate('create_success'), data: { id: n.id, code } };
  }

  async findOne(user: UserDto, id: string) {
    const c = await this.getOrFail(id, user);
    const orders: any[] = await this.repo.query(
      `SELECT id, code, "orderDate", status, "grandTotal" FROM sales_orders WHERE "contractId" = $1 AND "isDeleted" = false ORDER BY "orderDate"`,
      [id],
    );
    const used = orders
      .filter(o => o.status !== 'cancelled')
      .reduce((s, o) => s + Number(o.grandTotal), 0);
    return {
      data: {
        ...c,
        orders,
        usedValue: used,
        remainingValue: Number(c.contractValue) ? Number(c.contractValue) - used : null,
      },
    };
  }

  async pagination(user: UserDto, body: PaginationDto<ContractFilterDto>) {
    const { skip = 0, take = 20, where = {} as ContractFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.customer', 'cu')
      .leftJoinAndSelect('c.ownerEmployee', 'e')
      .where('c."isDeleted" = false');
    await applyScope(qb, this.repo.manager, user, 'c."ownerEmployeeId"');
    if (where.customerId) qb.andWhere('c."customerId" = :cid', { cid: where.customerId });
    if (where.status) qb.andWhere('c.status = :st', { st: where.status });
    if (where.expiringDays)
      qb.andWhere(`c.status = 'signed' AND c."endDate" <= (CURRENT_DATE + :d::int)`, {
        d: Number(where.expiringDays),
      });
    if (where.keyword)
      qb.andWhere('(c.code ILIKE :kw OR c.title ILIKE :kw OR c."contractNo" ILIKE :kw)', {
        kw: `%${where.keyword}%`,
      });
    const [data, total] = await qb
      .orderBy('c.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  /** Hằng ngày 7:30: nhắc gia hạn trước 60 và 30 ngày; hết hạn thì chuyển "hết hạn". */
  @Cron('30 7 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async daily() {
    if (process.env.CONTRACT_CRON_DISABLED === 'true') return { reminded: 0, expired: 0 };
    const today = vnDate();
    const expired = await this.repo.query(
      `UPDATE contracts SET status = 'expired' WHERE status = 'signed' AND "endDate" < $1 AND "isDeleted" = false RETURNING id`,
      [today],
    );
    let reminded = 0;
    for (const [days, flag] of [
      [60, 'reminded60'],
      [30, 'reminded30'],
    ] as const) {
      const rows = await this.repo
        .createQueryBuilder('c')
        .leftJoinAndSelect('c.customer', 'cu')
        .where(
          `c.status = 'signed' AND c."isDeleted" = false AND c."endDate" <= (CAST(:t AS date) + :d::int) AND c."${flag}" = false`,
          { t: today, d: days },
        )
        .getMany();
      for (const c of rows) {
        await this.activities.createSystemTask({
          ownerEmployeeId: c.ownerEmployeeId,
          customerId: c.customerId,
          subject: `Gia hạn hợp đồng ${c.code} (${c.customer?.name}) hết hạn ${c.endDate}`,
          description: `Còn khoảng ${days} ngày. Liên hệ khách, tạo cơ hội loại gia hạn nếu khách đồng ý.`,
          dueAt: new Date(Date.now() + 7 * 86_400_000),
          priority: days === 30 ? 'high' : 'normal',
          source: 'renewal',
          refType: `contract_${days}`,
          refId: c.id,
        });
        await this.repo.update(c.id, { [flag]: true } as any);
        reminded++;
      }
    }
    return { reminded, expired: expired[0]?.length ?? expired.length };
  }
}
