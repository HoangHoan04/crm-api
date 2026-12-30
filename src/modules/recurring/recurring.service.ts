import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DefTransaction } from '~/common/core/decorator';
import { plainLike, plainSql } from '~/common/helpers/plain-text';
import { applyScope, customerInScope, inScope } from '~/common/helpers/scope.helper';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { vnDate } from '~/common/helpers/vn-date';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, ProductEntity, RecurringOrderEntity } from '~/entities';
import { RecurringOrderRepo, RecurringOrderRunRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NotificationService } from '../notification/services/notification.service';
import { NumberSeriesService } from '../number-series/number-series.service';
import { SaveOrderDto } from '../sales/dto';
import { SalesOrderService } from '../sales/services/sales-order.service';
import { firstIndexFrom, occurrence, runDecision } from './recurring.rules';

const LOCK = 7_310_056;

export class RecurringLineDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsNumber() @Min(0.0001) qty: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) listPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) lineDiscountPercent?: number;
}
export class SaveRecurringDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsUUID() customerId: string;
  @ApiProperty() @IsIn(['week', 'month']) intervalUnit: string;
  @ApiProperty() @IsInt() @Min(1) @Max(24) intervalCount: number;
  @ApiProperty() @IsDateString() startDate: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string | null;
  @ApiProperty() @IsInt() @Min(0) @Max(30) leadDays: number;
  @ApiProperty() @IsBoolean() autoConfirm: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) orderDiscountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentTermId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shipToAddress?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string | null;
  @ApiProperty({ type: [RecurringLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RecurringLineDto)
  lines: RecurringLineDto[];
}
export class RecurringFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() customerId?: string;
}

/** K-15: đơn định kỳ. Tới kỳ thì lập đơn hàng thật, đi tiếp quy trình đơn hàng như thường. */
@Injectable()
export class RecurringOrderService {
  private readonly logger = new Logger(RecurringOrderService.name);

  constructor(
    private readonly repo: RecurringOrderRepo,
    private readonly runs: RecurringOrderRunRepo,
    private readonly orders: SalesOrderService,
    private readonly numbers: NumberSeriesService,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  private async getOrFail(user: UserDto, id: string) {
    const r = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!r || !(await inScope(this.repo.manager, user, r.ownerEmployeeId)))
      throw new NotFoundException(this.i18n.commonTranslate('recurring_not_found'));
    return r;
  }

  private dateAt(
    r: Pick<RecurringOrderEntity, 'startDate' | 'intervalUnit' | 'intervalCount'>,
    i: number,
  ) {
    return occurrence(r.startDate, r.intervalUnit, r.intervalCount, i);
  }
  /** Trạng thái sau khi kỳ tới là `index`: quá ngày kết thúc thì đơn định kỳ hết hạn. */
  private position(
    r: Pick<RecurringOrderEntity, 'startDate' | 'endDate' | 'intervalUnit' | 'intervalCount'>,
    index: number,
    status: string,
  ) {
    const nextDate = this.dateAt(r, index);
    return r.endDate && nextDate > r.endDate
      ? { nextIndex: index, nextDate: null, status: 'ended' }
      : { nextIndex: index, nextDate, status };
  }

  async pagination(user: UserDto, body: PaginationDto<RecurringFilterDto>) {
    const { skip = 0, take = 20, where = {} as RecurringFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('r')
      .leftJoin('r.customer', 'c')
      .addSelect(['c.id', 'c.code', 'c.name'])
      .leftJoin('r.ownerEmployee', 'e')
      .addSelect(['e.id', 'e.fullName'])
      .where('r."isDeleted" = false');
    await applyScope(qb, this.repo.manager, user, 'r."ownerEmployeeId"');
    if (where.status) qb.andWhere('r.status = :s', { s: where.status });
    if (where.customerId) qb.andWhere('r."customerId" = :c', { c: where.customerId });
    if (where.keyword)
      qb.andWhere(`${plainSql(`r.code || ' ' || r.name || ' ' || c.name`)} LIKE :k`, {
        k: plainLike(where.keyword),
      });
    const [data, total] = await qb
      .orderBy('r.nextDate', 'ASC', 'NULLS LAST')
      .addOrderBy('r.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  async detail(user: UserDto, id: string) {
    const r = await this.getOrFail(user, id);
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: r.customerId },
      select: { id: true, code: true, name: true },
    });
    const products: { id: string; name: string; code: string }[] = await this.repo.query(
      `SELECT id, name, code FROM products WHERE id = ANY($1::uuid[])`,
      [r.lines.map(l => l.productId)],
    );
    const runs = await this.runs.query(
      `SELECT x."dueDate"::text AS "dueDate", x.status, x.note, x."salesOrderId", o.code AS "orderCode", o."grandTotal"::float AS "grandTotal", o.status AS "orderStatus"
         FROM recurring_order_runs x LEFT JOIN sales_orders o ON o.id = x."salesOrderId"
        WHERE x."recurringOrderId" = $1 ORDER BY x."dueDate" DESC LIMIT 50`,
      [id],
    );
    const upcoming =
      r.status === 'active'
        ? [0, 1, 2, 3, 4]
            .map(i => this.dateAt(r, r.nextIndex + i))
            .filter(d => !r.endDate || d <= r.endDate)
        : [];
    return {
      data: {
        ...r,
        customer,
        lines: r.lines.map(l => ({ ...l, product: products.find(p => p.id === l.productId) })),
        runs,
        upcoming,
      },
    };
  }

  private async check(user: UserDto, dto: SaveRecurringDto) {
    if (!(await customerInScope(this.repo.manager, user, dto.customerId)))
      throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (dto.endDate && dto.endDate < dto.startDate) this.err('recurring_end_before_start');
    const ids = [...new Set(dto.lines.map(l => l.productId))];
    const n = await this.repo.manager
      .createQueryBuilder(ProductEntity, 'p')
      .where('p.id IN (:...ids) AND p."isDeleted" = false AND p."isActive" = true', { ids })
      .getCount();
    if (n !== ids.length) this.err('product_inactive');
    // Tính thử để thiếu giá hoặc dưới giá sàn thì báo ngay lúc nhập, không đợi tới kỳ.
    await this.orders.preview(user, {
      customerId: dto.customerId,
      orderDiscountPercent: dto.orderDiscountPercent,
      lines: dto.lines,
    });
    return this.repo.manager.findOneOrFail(CustomerEntity, { where: { id: dto.customerId } });
  }

  private fields(dto: SaveRecurringDto) {
    return {
      name: dto.name.trim(),
      intervalUnit: dto.intervalUnit,
      intervalCount: dto.intervalCount,
      startDate: dto.startDate.slice(0, 10),
      endDate: dto.endDate?.slice(0, 10) || null,
      leadDays: dto.leadDays,
      autoConfirm: dto.autoConfirm,
      orderDiscountPercent: dto.orderDiscountPercent ?? 0,
      paymentTermId: dto.paymentTermId || null,
      shipToAddress: dto.shipToAddress || null,
      note: dto.note || null,
      lines: dto.lines.map(l => ({
        productId: l.productId,
        qty: l.qty,
        listPrice: l.listPrice,
        lineDiscountPercent: l.lineDiscountPercent,
      })),
    };
  }

  @DefTransaction()
  async create(user: UserDto, dto: SaveRecurringDto) {
    const customer = await this.check(user, dto);
    const f = this.fields(dto);
    const pos = this.position(f, firstIndexFrom(f, vnDate()), 'active');
    if (!pos.nextDate) this.err('recurring_no_occurrence');
    const r = await this.repo.save(
      this.repo.create({
        ...f,
        ...pos,
        code: await this.numbers.next('recurringOrder'),
        customerId: dto.customerId,
        ownerEmployeeId: customer.ownerEmployeeId || user.employeeId,
        createdBy: user.id,
      } as any) as any,
    );
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: (r as any).id, code: (r as any).code },
    };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: SaveRecurringDto) {
    const r = await this.getOrFail(user, id);
    await this.check(user, { ...dto, customerId: r.customerId });
    const f = this.fields(dto);
    // Không lùi về kỳ đã lập đơn hoặc đã bỏ qua.
    const [{ last }] = await this.runs.query(
      `SELECT MAX("dueDate")::text AS last FROM recurring_order_runs WHERE "recurringOrderId" = $1 AND status <> 'failed'`,
      [id],
    );
    let index = firstIndexFrom(f, vnDate());
    while (last && this.dateAt(f, index) <= last) index++;
    await this.repo.update(id, {
      ...f,
      ...this.position(f, index, r.status === 'paused' ? 'paused' : 'active'),
      updatedBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async setStatus(user: UserDto, id: string, active: boolean) {
    const r = await this.getOrFail(user, id);
    if (r.status === 'ended') this.err('recurring_ended');
    if (!active) await this.repo.update(id, { status: 'paused', updatedBy: user.id });
    else
      await this.repo.update(id, {
        ...this.position(r, firstIndexFrom(r, vnDate(), r.nextIndex), 'active'),
        updatedBy: user.id,
      });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async remove(user: UserDto, id: string) {
    await this.getOrFail(user, id);
    await this.repo.update(id, { isDeleted: true, deletedAt: new Date(), deletedBy: user.id });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  /** Khách báo nghỉ một kỳ. */
  @DefTransaction()
  async skipNext(user: UserDto, id: string) {
    await this.getOrFail(user, id);
    const r = await this.lockActive(id);
    if (!r) this.err('recurring_not_active');
    await this.record(r!, 'skipped', user.id, null, `${user.name ?? user.username} bỏ qua kỳ này`);
    await this.advance(r!);
    return { message: this.i18n.commonTranslate('recurring_skipped', { d: r!.nextDate! }) };
  }

  /** Lập đơn cho kỳ tới ngay, không chờ tới ngày. */
  async runNow(user: UserDto, id: string) {
    await this.getOrFail(user, id);
    const out = await this.createOrder(id, user);
    if (!out) this.err('recurring_not_active');
    return { message: this.i18n.commonTranslate('create_success'), data: out };
  }

  // ---------- Chạy theo lịch ----------

  @Cron('0 5 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async daily() {
    const lock = this.repo.manager.connection.createQueryRunner();
    try {
      const [{ ok }] = await lock.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
      if (!ok) return;
      try {
        await this.runDue();
      } finally {
        await lock.query(`SELECT pg_advisory_unlock($1)`, [LOCK]);
      }
    } catch (e: any) {
      this.logger.error(`Đơn định kỳ: ${e?.message}`);
    } finally {
      await lock.release();
    }
  }

  async runDue(today = vnDate()) {
    const list: { id: string }[] = await this.repo.query(
      `SELECT id FROM recurring_orders WHERE "isDeleted" = false AND status = 'active' AND "nextDate" - "leadDays" <= $1::date`,
      [today],
    );
    const out = { created: 0, failed: 0, skipped: 0 };
    for (const { id } of list) {
      // Máy chủ nghỉ lâu thì có thể dồn vài kỳ; đi lần lượt tới khi hết kỳ phải chạy.
      for (let i = 0; i < 100; i++) {
        const r = await this.repo.findOne({ where: { id, status: 'active', isDeleted: false } });
        if (!r?.nextDate) break;
        const d = runDecision(r.nextDate, r.leadDays, today);
        if (d === 'wait') break;
        if (d === 'skip') {
          await this.skipLate(id);
          out.skipped++;
          continue;
        }
        try {
          await this.createOrder(id, null);
          out.created++;
        } catch (e: any) {
          await this.fail(r, e);
          out.failed++;
          break;
        }
      }
    }
    return out;
  }

  private lockActive(id: string) {
    return this.repo.findOne({
      where: { id, status: 'active', isDeleted: false },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private async record(
    r: RecurringOrderEntity,
    status: string,
    by: string,
    salesOrderId: string | null,
    note: string | null,
  ) {
    await this.runs.query(
      `INSERT INTO recurring_order_runs ("recurringOrderId", "dueDate", status, "salesOrderId", note, "createdBy")
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT ("recurringOrderId", "dueDate") DO UPDATE SET status = $3, "salesOrderId" = $4, note = $5, "updatedDate" = now()`,
      [r.id, r.nextDate, status, salesOrderId, note, by],
    );
  }
  private advance(r: RecurringOrderEntity) {
    return this.repo.update(r.id!, this.position(r, r.nextIndex + 1, 'active'));
  }

  @DefTransaction()
  private async skipLate(id: string) {
    const r = await this.lockActive(id);
    if (!r) return;
    await this.record(r, 'skipped', SYSTEM_USER.id, null, 'Đã quá ngày giao hơn 3 ngày');
    await this.advance(r);
  }

  /** Lập đơn và chuyển kỳ trong cùng một giao dịch, nên không thể có hai đơn cho một kỳ. */
  @DefTransaction()
  private async makeOrder(id: string, user: UserDto | null) {
    const r = await this.lockActive(id);
    if (!r?.nextDate) return null;
    const by = { ...(user ?? SYSTEM_USER), employeeId: r.ownerEmployeeId, customerId: undefined };
    const today = vnDate();
    const res = await this.orders.create(
      by as UserDto,
      {
        customerId: r.customerId,
        expectedDeliveryDate: r.nextDate < today ? today : r.nextDate,
        paymentTermId: r.paymentTermId ?? undefined,
        shipToAddress: r.shipToAddress ?? undefined,
        orderDiscountPercent: Number(r.orderDiscountPercent),
        note: [`Đơn định kỳ ${r.code}, kỳ ${r.nextDate}`, r.note].filter(Boolean).join('\n'),
        lines: r.lines,
      } as SaveOrderDto,
    );
    await this.record(r, 'created', by.id, res.data.id, null);
    await this.advance(r);
    return { ...res.data, by: by as UserDto, r };
  }

  private async createOrder(id: string, user: UserDto | null) {
    const o = await this.makeOrder(id, user);
    if (!o) return null;
    let state = 'Đơn nháp, bạn xem rồi xác nhận.';
    if (o.r.autoConfirm)
      try {
        const c = await this.orders.confirm(o.by, o.id);
        state = c.message;
      } catch (e: any) {
        // Đơn đã có, chỉ là chưa xác nhận được: để người phụ trách xem.
        state = `Chưa xác nhận được: ${e?.message ?? 'lỗi'}`.slice(0, 500);
        await this.runs.update({ salesOrderId: o.id }, { note: state });
      }
    if (!user)
      await this.notices.toEmployees([o.r.ownerEmployeeId], {
        kind: 'order',
        title: `Đơn định kỳ ${o.r.name}: ${o.code}`,
        body: state,
        refType: 'sales_order',
        refId: o.id,
      });
    return { id: o.id, code: o.code };
  }

  private async fail(r: RecurringOrderEntity, e: any) {
    const known = e instanceof BusinessException || e instanceof NotFoundException;
    const note = (known ? e.message : 'Lỗi máy chủ').slice(0, 500);
    if (!known) this.logger.error(`Đơn định kỳ ${r.code}: ${e?.message}`);
    await this.record(r, 'failed', SYSTEM_USER.id, null, note);
    await this.notices.toEmployees([r.ownerEmployeeId], {
      kind: 'order',
      title: `Chưa lập được đơn định kỳ ${r.code}`,
      body: `${note}. Hệ thống thử lại vào sáng mai.`,
      refType: 'recurring_order',
      refId: r.id,
    });
  }
}
