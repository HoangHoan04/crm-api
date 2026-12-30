import { Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { plainLike, plainSql } from '~/common/helpers/plain-text';
import { vnDate } from '~/common/helpers/vn-date';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  AppliedPromotion,
  CustomerEntity,
  ProductEntity,
  PromotionCodeEntity,
  PromotionEntity,
} from '~/entities';
import { PromotionCodeRepo, PromotionRepo, PromotionUseRepo } from '~/repositories';
import { ActionLogService } from '../action-log/action-log.service';
import { BaseCatalogService } from '../catalog/base-catalog.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { CodeFilterDto, CreateCodesDto, PromotionFilterDto, SavePromotionDto } from './dto';
import { applyPromotions, inWindow, normalizeCoupon, PromoLine } from './promotion.rules';

export type PromotionDoc = 'sales_order' | 'pos_sale';
export interface PromotionContext {
  channel: string;
  customerId: string;
  /** Khách lẻ không để lại thông tin: chương trình theo nhóm khách hoặc theo lượt mỗi khách không áp được. */
  anonymous?: boolean;
  lines: PromoLine[];
  codes?: string[];
}
export interface PromotionOutcome {
  lineDiscounts: number[];
  applied: AppliedPromotion[];
  hints: { name: string; productId: string; productName: string; qty: number }[];
  /** Mã khách đưa nhưng không dùng được, kèm lý do. */
  rejected: { code: string; reason: string }[];
  total: number;
}

// Bỏ các ký tự dễ đọc nhầm (0/O, 1/I/L).
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const randomCode = (n: number) =>
  Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

@Injectable()
export class PromotionService extends BaseCatalogService<PromotionEntity> {
  protected readonly entityType = 'PromotionEntity';
  protected readonly label = 'khuyến mại';
  protected readonly extraFields = [
    'promoType',
    'validFrom',
    'validTo',
    'timeFrom',
    'timeTo',
    'weekdays',
    'channels',
    'customerGroupId',
    'minTierId',
    'minAmount',
    'productIds',
    'discountPercent',
    'discountAmount',
    'maxDiscount',
    'buyQty',
    'getQty',
    'getProductId',
    'requiresCode',
    'stackable',
    'priority',
    'usageLimit',
    'perCustomerLimit',
  ];

  constructor(
    protected readonly repo: PromotionRepo,
    private readonly codes: PromotionCodeRepo,
    private readonly uses: PromotionUseRepo,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(repo, i18n, actionLog);
  }

  private err(key: string, args?: Record<string, any>): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args));
  }

  protected async validate(p: Partial<PromotionEntity>) {
    if (p.validTo && p.validTo < p.validFrom!) this.err('promo_dates_invalid');
    if (!!p.timeFrom !== !!p.timeTo || (p.timeFrom && p.timeFrom === p.timeTo))
      this.err('promo_time_invalid');
    const percent = Number(p.discountPercent || 0);
    const amount = Number(p.discountAmount || 0);
    if (p.promoType === 'buy_get') {
      if (!(Number(p.buyQty) > 0) || !(Number(p.getQty) > 0)) this.err('promo_buy_get_required');
    } else if (percent > 0 === amount > 0) this.err('promo_one_discount');
    const ids = [...(p.productIds ?? []), ...(p.getProductId ? [p.getProductId] : [])];
    if (ids.length) {
      const n = await this.repo.manager.count(ProductEntity, {
        where: { id: In(ids), isDeleted: false },
      });
      if (n !== new Set(ids).size) this.err('promo_product_unknown');
    }
  }

  /** Đang chạy và còn lượt thì phần tiền đã áp trên chứng từ cũ không đổi; sửa chỉ ảnh hưởng chứng từ mới. */
  async list(body: PaginationDto<PromotionFilterDto>) {
    const { skip = 0, take = 20, where = {} as PromotionFilterDto } = body;
    const qb = this.repo.createQueryBuilder('p').where('p."isDeleted" = false');
    if (where.keyword)
      qb.andWhere(`(${plainSql('p.name')} LIKE :kw OR ${plainSql('p.code')} LIKE :kw)`, {
        kw: plainLike(where.keyword),
      });
    if (where.promoType) qb.andWhere('p."promoType" = :t', { t: where.promoType });
    if (where.running)
      qb.andWhere(
        'p."isActive" = true AND p."validFrom" <= :d AND (p."validTo" IS NULL OR p."validTo" >= :d)',
        { d: vnDate() },
      );
    const [data, total] = await qb
      .orderBy('p.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  async detail(id: string) {
    const p = await this.getOrFail(id);
    const products =
      p.productIds.length || p.getProductId
        ? await this.repo.manager.find(ProductEntity, {
            where: { id: In([...p.productIds, ...(p.getProductId ? [p.getProductId] : [])]) },
            select: { id: true, code: true, name: true },
          })
        : [];
    const [sum] = await this.repo.query(
      `SELECT COUNT(*)::int AS uses, COUNT(DISTINCT "customerId")::int AS customers,
              COALESCE(SUM("discountAmount"),0)::float AS discount, COALESCE(SUM("netAmount"),0)::float AS revenue
         FROM promotion_uses WHERE "promotionId" = $1 AND "releasedAt" IS NULL AND "isDeleted" = false`,
      [id],
    );
    const recent = await this.repo.query(
      `SELECT u.id, u."docType", u."docId", u."docCode", u."discountAmount", u."netAmount", u."releasedAt",
              u."createdDate", c.name AS "customerName", k.code AS "couponCode"
         FROM promotion_uses u LEFT JOIN customers c ON c.id = u."customerId"
         LEFT JOIN promotion_codes k ON k.id = u."codeId"
        WHERE u."promotionId" = $1 AND u."isDeleted" = false ORDER BY u."createdDate" DESC LIMIT 20`,
      [id],
    );
    return { data: { ...p, products, stats: sum, recent } };
  }

  // ---------- Mã giảm giá ----------

  @DefTransaction()
  async createCodes(user: UserDto, promotionId: string, dto: CreateCodesDto) {
    const p = await this.getOrFail(promotionId);
    if (!p.requiresCode) this.err('promo_no_code_needed');
    const base = {
      promotionId,
      customerId: dto.customerId ?? null,
      usageLimit: dto.usageLimit ?? (dto.code ? null : 1),
      expiresOn: dto.expiresOn ?? null,
      createdBy: user.id,
    };
    let list: string[];
    if (dto.code) {
      const code = normalizeCoupon(dto.code);
      if (!/^[A-Z0-9_-]{3,50}$/.test(code)) this.err('promo_code_format');
      if (await this.codes.count({ where: { code, isDeleted: false } })) this.err('code_existing');
      list = [code];
    } else {
      if (!dto.count) this.err('promo_code_format');
      const prefix = normalizeCoupon(dto.prefix ?? '').replace(/[^A-Z0-9_-]/g, '');
      const set = new Set<string>();
      while (set.size < dto.count) set.add(prefix + randomCode(8));
      list = [...set];
    }
    for (let i = 0; i < list.length; i += 500)
      await this.codes.insert(
        list.slice(i, i + 500).map(code => ({ ...base, id: uuidv4(), code })),
      );
    await this.log(user, promotionId, 'UPDATE', `Tạo ${list.length} mã cho ${p.name}`, {}, {});
    return { message: this.i18n.commonTranslate('create_success'), data: { codes: list } };
  }

  async listCodes(promotionId: string, body: PaginationDto<CodeFilterDto>) {
    const { skip = 0, take = 20, where = {} as CodeFilterDto } = body;
    const args: unknown[] = [promotionId, `%${normalizeCoupon(where.keyword ?? '')}%`];
    const cond = `k."promotionId" = $1 AND k."isDeleted" = false AND k.code LIKE $2`;
    const data = await this.repo.query(
      `SELECT k.id, k.code, k."usageLimit", k."usedCount", k."expiresOn", k."isActive", c.name AS "customerName"
         FROM promotion_codes k LEFT JOIN customers c ON c.id = k."customerId"
        WHERE ${cond} ORDER BY k."createdDate" DESC, k.code LIMIT $3 OFFSET $4`,
      [...args, take, skip],
    );
    const [{ n }] = await this.repo.query(
      `SELECT COUNT(*)::int AS n FROM promotion_codes k WHERE ${cond}`,
      args,
    );
    return { data, total: n };
  }

  async setCodeActive(user: UserDto, codeId: string, isActive: boolean) {
    const k = await this.codes.findOne({ where: { id: codeId, isDeleted: false } });
    if (!k) this.notFound();
    await this.codes.update(codeId, { isActive, updatedBy: user.id });
    await this.log(
      user,
      k.promotionId,
      'UPDATE',
      `${isActive ? 'Mở lại' : 'Khóa'} mã ${k.code}`,
      {},
      {},
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Áp vào chứng từ ----------

  /** Tính khuyến mại cho giỏ hàng, không ghi gì. */
  async evaluate(ctx: PromotionContext, at = new Date()): Promise<PromotionOutcome> {
    const wanted = [...new Set((ctx.codes ?? []).map(normalizeCoupon).filter(Boolean))];
    const today = vnDate(at);
    const running = await this.repo
      .createQueryBuilder('p')
      .where('p."isDeleted" = false AND p."isActive" = true')
      .andWhere('p."validFrom" <= :hi AND (p."validTo" IS NULL OR p."validTo" >= :lo)', {
        hi: today,
        lo: vnDate(new Date(at.getTime() - 86_400_000)),
      })
      .getMany();
    const found = wanted.length
      ? await this.codes.find({ where: { code: In(wanted), isDeleted: false } })
      : [];
    const byId = new Map(running.map(p => [p.id!, p]));
    const customer = ctx.anonymous
      ? null
      : await this.repo.manager.findOne(CustomerEntity, { where: { id: ctx.customerId } });
    const usedBy = new Map<string, number>();
    const limited = running.filter(p => p.perCustomerLimit).map(p => p.id);
    if (customer && limited.length)
      for (const r of await this.repo.query(
        `SELECT "promotionId", COUNT(*)::int AS n FROM promotion_uses
          WHERE "customerId" = $1 AND "promotionId" = ANY($2::uuid[]) AND "releasedAt" IS NULL AND "isDeleted" = false
          GROUP BY 1`,
        [customer.id, limited],
      ))
        usedBy.set(r.promotionId, r.n);

    // Doanh số tối thiểu của các hạng, dùng so hạng cao thấp.
    const tierMin = new Map<string, number>();
    if (running.some(p => p.minTierId))
      for (const t of await this.repo.query(
        `SELECT id, "minRevenue"::float AS min FROM membership_tiers WHERE "isDeleted" = false`,
      ))
        tierMin.set(t.id, t.min);

    /** Lý do không áp được, null là áp được. */
    const block = (p: PromotionEntity): string | null => {
      if (!inWindow(p, at)) return 'promo_not_now';
      if (!p.channels.includes(ctx.channel)) return 'promo_wrong_channel';
      if (p.usageLimit && p.usedCount >= p.usageLimit) return 'promo_exhausted';
      if ((p.customerGroupId || p.perCustomerLimit || p.minTierId) && !customer)
        return 'promo_need_customer';
      if (p.customerGroupId && p.customerGroupId !== customer?.customerGroupId)
        return 'promo_wrong_customer';
      if (
        p.minTierId &&
        (tierMin.get(customer?.tierId ?? '') ?? -1) < (tierMin.get(p.minTierId) ?? Infinity)
      )
        return 'promo_low_tier';
      if (p.perCustomerLimit && (usedBy.get(p.id!) ?? 0) >= p.perCustomerLimit)
        return 'promo_customer_limit';
      return null;
    };
    const rejected: PromotionOutcome['rejected'] = [];
    const reject = (code: string, key: string) =>
      rejected.push({ code, reason: this.i18n.commonTranslate(key) });
    const codeOf = new Map<string, PromotionCodeEntity>();
    for (const w of wanted) {
      const k = found.find(x => x.code === w);
      const p = k && byId.get(k.promotionId);
      if (!k || !k.isActive) reject(w, 'promo_code_unknown');
      else if (!p || (k.expiresOn && k.expiresOn < today)) reject(w, 'promo_code_expired');
      else if (k.usageLimit && k.usedCount >= k.usageLimit) reject(w, 'promo_exhausted');
      else if (k.customerId && k.customerId !== customer?.id) reject(w, 'promo_wrong_customer');
      else {
        const why = block(p);
        if (why) reject(w, why);
        else if (codeOf.has(p.id!)) reject(w, 'promo_same_program');
        else codeOf.set(p.id!, k);
      }
    }
    const usable = running.filter(p => (p.requiresCode ? codeOf.has(p.id!) : !block(p)));
    const r = applyPromotions(usable as any, ctx.lines);
    for (const [pid, k] of codeOf)
      if (!r.applied.some(a => a.promotionId === pid))
        reject(k.code, r.applied.length ? 'promo_better_applied' : 'promo_not_eligible');
    const names = r.hints.length
      ? await this.repo.manager.find(ProductEntity, {
          where: { id: In(r.hints.map(h => h.productId)) },
          select: { id: true, name: true },
        })
      : [];
    return {
      lineDiscounts: r.lineDiscounts,
      total: r.total,
      applied: r.applied.map(a => {
        const k = byId.get(a.promotionId)!.requiresCode ? codeOf.get(a.promotionId) : undefined;
        return { ...a, codeId: k?.id ?? null, couponCode: k?.code ?? null };
      }),
      hints: r.hints.map(h => ({
        name: h.name,
        productId: h.productId,
        productName: names.find(n => n.id === h.productId)?.name ?? '',
        qty: h.qty,
      })),
      rejected,
    };
  }

  /** Ghi nhận lượt dùng, gọi trong giao dịch của chứng từ. Hết lượt đúng lúc này thì chặn. */
  async commit(
    doc: { type: PromotionDoc; id: string; code: string; customerId: string; netAmount: number },
    applied: AppliedPromotion[],
    userId?: string,
  ) {
    // Khóa theo thứ tự cố định để hai chứng từ cùng lúc không chờ vòng nhau.
    for (const a of [...applied].sort((x, y) => (x.promotionId < y.promotionId ? -1 : 1))) {
      const [rows] = await this.repo.query(
        `UPDATE promotions SET "usedCount" = "usedCount" + 1
          WHERE id = $1 AND "isActive" = true AND "isDeleted" = false AND ("validTo" IS NULL OR "validTo" >= $2)
            AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit") RETURNING "perCustomerLimit"`,
        [a.promotionId, vnDate(new Date(Date.now() - 86_400_000))],
      );
      if (!rows.length) this.err('promo_no_longer', { name: a.name });
      if (rows[0].perCustomerLimit) {
        const [{ n }] = await this.repo.query(
          `SELECT COUNT(*)::int AS n FROM promotion_uses
            WHERE "promotionId" = $1 AND "customerId" = $2 AND "releasedAt" IS NULL AND "isDeleted" = false`,
          [a.promotionId, doc.customerId],
        );
        if (n >= rows[0].perCustomerLimit) this.err('promo_no_longer', { name: a.name });
      }
      if (a.codeId) {
        const [ks] = await this.repo.query(
          `UPDATE promotion_codes SET "usedCount" = "usedCount" + 1
            WHERE id = $1 AND "isActive" = true AND "isDeleted" = false
              AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit") RETURNING id`,
          [a.codeId],
        );
        if (!ks.length) this.err('promo_no_longer', { name: a.couponCode ?? a.name });
      }
      await this.uses.insert({
        id: uuidv4(),
        promotionId: a.promotionId,
        codeId: a.codeId ?? null,
        customerId: doc.customerId,
        docType: doc.type,
        docId: doc.id,
        docCode: doc.code,
        discountAmount: a.amount,
        netAmount: doc.netAmount,
        createdBy: userId,
      });
    }
  }

  /** Hủy chứng từ: trả lại lượt dùng. */
  async release(type: PromotionDoc, docId: string) {
    const [rows] = await this.repo.query(
      `UPDATE promotion_uses SET "releasedAt" = now()
        WHERE "docType" = $1 AND "docId" = $2 AND "releasedAt" IS NULL AND "isDeleted" = false
        RETURNING "promotionId", "codeId"`,
      [type, docId],
    );
    for (const r of [...rows].sort((x: any, y: any) => (x.promotionId < y.promotionId ? -1 : 1))) {
      await this.repo.query(
        `UPDATE promotions SET "usedCount" = GREATEST("usedCount" - 1, 0) WHERE id = $1`,
        [r.promotionId],
      );
      if (r.codeId)
        await this.repo.query(
          `UPDATE promotion_codes SET "usedCount" = GREATEST("usedCount" - 1, 0) WHERE id = $1`,
          [r.codeId],
        );
    }
  }

  saveDto(dto: SavePromotionDto) {
    return {
      ...dto,
      validTo: dto.validTo || null,
      timeFrom: dto.timeFrom || null,
      timeTo: dto.timeTo || null,
      weekdays: dto.weekdays ?? [],
      productIds: [...new Set(dto.productIds ?? [])],
    };
  }
}
