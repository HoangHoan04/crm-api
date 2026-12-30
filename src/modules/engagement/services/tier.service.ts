import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsHexColor,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Not } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { customerInScope } from '~/common/helpers/scope.helper';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { vnDate } from '~/common/helpers/vn-date';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { CustomerEntity, MembershipTierEntity } from '~/entities';
import { AppSettingRepo, CustomerTierLogRepo, MembershipTierRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NotificationService } from '../../notification/services/notification.service';
import { decideTier, nextTier } from '../tier.rules';

const KEY = 'MEMBERSHIP';
const LOCK = 7_310_054;

export class SaveTierDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) code: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) name: string;
  @ApiProperty() @IsNumber() @Min(0) minRevenue: number;
  @ApiProperty() @IsNumber() @Min(1) @Max(10) pointMultiplier: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) benefits?: string;
  @ApiPropertyOptional() @IsOptional() @IsHexColor() color?: string;
}
export class MembershipConfigDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
  @ApiProperty({ description: 'Xét doanh số trong bao nhiêu tháng gần nhất' })
  @IsInt()
  @Min(1)
  @Max(60)
  lookbackMonths: number;
  @ApiProperty({ description: 'Lên hạng rồi thì giữ ít nhất bao nhiêu tháng' })
  @IsInt()
  @Min(0)
  @Max(60)
  holdMonths: number;
}
export class SetTierDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() tierId?: string | null;
  @ApiProperty({ description: 'Giữ hạng này đến hết ngày' }) @IsDateString() holdUntil: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) note: string;
}

const DEFAULT: MembershipConfigDto = { enabled: false, lookbackMonths: 12, holdMonths: 12 };
const addMonths = (ymd: string, m: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + m);
  // 31/01 cộng một tháng là cuối tháng 2, không tràn sang tháng 3.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
};

/** Doanh số trước thuế trong kỳ: đơn đã giao, hóa đơn quầy, trừ hàng trả. $1 ngày xét, $2 số tháng, $3 khách hoặc null. */
const REVENUE = `
  SELECT x."customerId", SUM(x.amt) AS revenue FROM (
    SELECT o."customerId", o."netAmount" AS amt FROM sales_orders o
     WHERE o."isDeleted" = false AND o."deliveryStatus" IN ('partial','full') AND o.status <> 'cancelled'
       AND o."orderDate" > ($1::date - make_interval(months => $2)) AND ($3::uuid IS NULL OR o."customerId" = $3)
    UNION ALL
    SELECT s."customerId", s.subtotal - s."discountAmount" FROM pos_sales s JOIN pos_profiles pp ON pp.id = s."posProfileId"
     WHERE s."isDeleted" = false AND s.status = 'completed' AND s."customerId" <> pp."walkInCustomerId"
       AND s."soldAt" > ($1::date - make_interval(months => $2)) AND ($3::uuid IS NULL OR s."customerId" = $3)
    UNION ALL
    SELECT r."customerId", -r.subtotal FROM sales_returns r
     WHERE r."isDeleted" = false AND r.status = 'completed'
       AND r."requestDate" > ($1::date - make_interval(months => $2)) AND ($3::uuid IS NULL OR r."customerId" = $3)
  ) x GROUP BY 1`;

/** K-09: hạng thành viên lên xuống theo doanh số, kèm quyền lợi nhân điểm và khuyến mại riêng. */
@Injectable()
export class TierService {
  private readonly logger = new Logger(TierService.name);

  constructor(
    private readonly repo: MembershipTierRepo,
    private readonly logs: CustomerTierLogRepo,
    private readonly settings: AppSettingRepo,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  async config(): Promise<MembershipConfigDto> {
    const s = await this.settings.findOne({ where: { settingKey: KEY, isDeleted: false } });
    return s?.value ? { ...DEFAULT, ...JSON.parse(s.value) } : DEFAULT;
  }

  async saveConfig(user: UserDto, d: MembershipConfigDto) {
    const value = JSON.stringify({
      enabled: d.enabled,
      lookbackMonths: d.lookbackMonths,
      holdMonths: d.holdMonths,
    });
    const s = await this.settings.findOne({ where: { settingKey: KEY } });
    if (s) await this.settings.update(s.id!, { value, isDeleted: false, updatedBy: user.id });
    else
      await this.settings.insert({
        settingKey: KEY,
        tab: 'membership',
        fieldType: 'json',
        value,
        createdBy: user.id,
      } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Hạng còn dùng, thấp trước. */
  private async active(): Promise<(MembershipTierEntity & { id: string })[]> {
    const rows = await this.repo.find({
      where: { isDeleted: false },
      order: { minRevenue: 'ASC' },
    });
    return rows.map(r => ({ ...r, id: r.id!, minRevenue: Number(r.minRevenue) })) as any;
  }

  async list() {
    const counts: { id: string; n: number }[] = await this.repo.query(
      `SELECT "tierId" AS id, COUNT(*)::int AS n FROM customers WHERE "tierId" IS NOT NULL AND "isDeleted" = false GROUP BY 1`,
    );
    const rows = await this.active();
    return {
      data: rows.map(r => ({
        ...r,
        pointMultiplier: Number(r.pointMultiplier),
        customers: counts.find(c => c.id === r.id)?.n ?? 0,
      })),
      config: await this.config(),
    };
  }

  async selectBox() {
    return (await this.active()).map(t => ({ value: t.id, label: t.name }));
  }

  async save(user: UserDto, dto: SaveTierDto, id?: string) {
    const other = id ? { id: Not(id) } : {};
    if (await this.repo.exists({ where: { code: dto.code, isDeleted: false, ...other } }))
      this.err('tier_code_taken');
    if (
      await this.repo.exists({ where: { minRevenue: dto.minRevenue, isDeleted: false, ...other } })
    )
      this.err('tier_revenue_taken');
    const data = {
      code: dto.code,
      name: dto.name,
      minRevenue: dto.minRevenue,
      pointMultiplier: dto.pointMultiplier,
      benefits: dto.benefits || null,
      ...(dto.color && { color: dto.color }),
    };
    if (id) await this.repo.update(id, { ...data, updatedBy: user.id });
    else await this.repo.insert({ ...data, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate(id ? 'update_success' : 'create_success') };
  }

  async remove(user: UserDto, id: string) {
    const [used] = await this.repo.query(
      `SELECT (SELECT COUNT(*) FROM customers WHERE "tierId" = $1 AND "isDeleted" = false)
            + (SELECT COUNT(*) FROM promotions WHERE "minTierId" = $1 AND "isDeleted" = false) AS n`,
      [id],
    );
    if (Number(used.n)) this.err('tier_in_use');
    await this.repo.update(id, { isDeleted: true, deletedAt: new Date(), deletedBy: user.id });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  /** Hệ số nhân điểm theo hạng hiện tại của khách; tắt chương trình thì là 1. */
  async multiplier(customerId: string): Promise<number> {
    if (!(await this.config()).enabled) return 1;
    const [r] = await this.repo.query(
      `SELECT t."pointMultiplier" AS m FROM customers c JOIN membership_tiers t ON t.id = c."tierId" AND t."isDeleted" = false
        WHERE c.id = $1`,
      [customerId],
    );
    return r ? Number(r.m) : 1;
  }

  // ---------- Xét hạng ----------

  @Cron('30 1 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async nightly() {
    if (!(await this.config()).enabled) return;
    try {
      await this.run();
    } catch (e: any) {
      this.logger.error(`Xét hạng thành viên: ${e?.message}`);
    }
  }

  async runNow() {
    if (!(await this.config()).enabled) this.err('membership_off');
    const r = await this.run();
    return { message: this.i18n.commonTranslate('tier_reviewed', r), data: r };
  }

  @DefTransaction()
  private async run() {
    await this.repo.query(`SELECT pg_advisory_xact_lock($1)`, [LOCK]);
    const cfg = await this.config();
    const today = vnDate();
    const tiers = await this.active();
    const rows: {
      id: string;
      name: string;
      owner: string | null;
      tierId: string | null;
      hold: string | null;
      revenue: string | null;
    }[] = await this.repo.query(
      `SELECT c.id, c.name, c."ownerEmployeeId" AS owner, c."tierId", c."tierHoldUntil"::text AS hold, r.revenue
         FROM customers c LEFT JOIN (${REVENUE}) r ON r."customerId" = c.id
        WHERE c."isDeleted" = false AND (c."tierId" IS NOT NULL OR r.revenue > 0)`,
      [today, cfg.lookbackMonths, null],
    );
    const out = { up: 0, down: 0 };
    for (const c of rows) {
      const revenue = Number(c.revenue ?? 0);
      const d = decideTier(tiers, revenue, c.tierId, c.hold, today);
      if (d.move === 'keep') continue;
      await this.repo.manager.update(CustomerEntity, c.id, {
        tierId: d.tierId,
        tierHoldUntil: d.tierId ? addMonths(today, cfg.holdMonths) : null,
      } as any);
      if (d.move === 'renew') continue;
      out[d.move]++;
      await this.logs.insert({
        customerId: c.id,
        fromTierId: c.tierId,
        toTierId: d.tierId,
        revenue,
        source: 'auto',
        createdBy: SYSTEM_USER.id,
      } as any);
      // Lần xếp hạng đầu tiên không báo, tránh dồn hàng loạt thông báo khi mới bật.
      if (c.tierId)
        await this.notices.toEmployees([c.owner], {
          kind: 'system',
          title: `${c.name} ${d.move === 'up' ? 'lên' : 'xuống'} hạng ${tiers.find(t => t.id === d.tierId)?.name ?? 'thường'}`,
          refType: 'customer',
          refId: c.id,
        });
    }
    return out;
  }

  // ---------- Từng khách ----------

  async forCustomer(user: UserDto, customerId: string) {
    if (!(await customerInScope(this.repo.manager, user, customerId)))
      throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    const cfg = await this.config();
    const c: any = await this.repo.manager.findOne(CustomerEntity, { where: { id: customerId } });
    const tiers = await this.active();
    const [r] = await this.repo.query(REVENUE, [vnDate(), cfg.lookbackMonths, customerId]);
    const revenue = Number(r?.revenue ?? 0);
    const next = nextTier(tiers, revenue, c?.tierId);
    const history = await this.repo.query(
      `SELECT l.id, l."createdDate", l.source, l.note, l.revenue::float, a.name AS "fromName", b.name AS "toName"
         FROM customer_tier_logs l LEFT JOIN membership_tiers a ON a.id = l."fromTierId" LEFT JOIN membership_tiers b ON b.id = l."toTierId"
        WHERE l."customerId" = $1 ORDER BY l."createdDate" DESC LIMIT 20`,
      [customerId],
    );
    return {
      data: {
        enabled: cfg.enabled,
        lookbackMonths: cfg.lookbackMonths,
        tier: tiers.find(t => t.id === c?.tierId) ?? null,
        holdUntil: c?.tierHoldUntil ?? null,
        revenue,
        next: next
          ? { name: tiers.find(t => t.id === next.id)!.name, missing: next.missing }
          : null,
        history,
      },
    };
  }

  /** Xếp hạng tay cho khách đặc biệt; giữ tới ngày đã chọn rồi hệ thống xét lại. */
  @DefTransaction()
  async setManual(user: UserDto, customerId: string, dto: SetTierDto) {
    if (!(await customerInScope(this.repo.manager, user, customerId)))
      throw new NotFoundException();
    if (dto.tierId && !(await this.repo.exists({ where: { id: dto.tierId, isDeleted: false } })))
      this.err('tier_not_found');
    const c: any = await this.repo.manager.findOneOrFail(CustomerEntity, {
      where: { id: customerId },
    });
    await this.repo.manager.update(CustomerEntity, customerId, {
      tierId: dto.tierId || null,
      tierHoldUntil: dto.tierId ? dto.holdUntil : null,
      updatedBy: user.id,
    } as any);
    const cfg = await this.config();
    const [r] = await this.repo.query(REVENUE, [vnDate(), cfg.lookbackMonths, customerId]);
    await this.logs.insert({
      customerId,
      fromTierId: c.tierId ?? null,
      toTierId: dto.tierId || null,
      revenue: Number(r?.revenue ?? 0),
      source: 'manual',
      note: `${user.name ?? user.username}: ${dto.note}`.slice(0, 500),
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
