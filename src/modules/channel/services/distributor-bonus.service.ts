import { Injectable, NotFoundException } from '@nestjs/common';
import { In, IsNull } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  DistributorBonusRepo,
  DistributorBonusSchemeRepo,
  DistributorOrderRepo,
} from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { pickBonusScheme } from '../channel.rules';
import { SaveBonusSchemeDto } from '../dto';

const VERIFIERS = ['QUAN_LY_KENH', 'GD_KINH_DOANH', 'GIAM_DOC'];
const LOCKERS = ['GD_KINH_DOANH', 'GIAM_DOC'];

/** QT-81: thưởng nhà phân phối tính trên bán ra đã kiểm chứng, không tính trên bán vào. */
@Injectable()
export class DistributorBonusService {
  constructor(
    private readonly orders: DistributorOrderRepo,
    private readonly schemeRepo: DistributorBonusSchemeRepo,
    private readonly bonuses: DistributorBonusRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  private async assertRole(user: UserDto, allowed: string[]) {
    if (user.isAdmin) return;
    const roles = await getRoleCodes(this.orders.manager, user.id);
    if (!allowed.some(r => roles.has(r))) this.err('bonus_role_required');
  }

  private range(period: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) this.err('period_invalid');
    const [y, m] = period.split('-').map(Number);
    return {
      from: `${period}-01`,
      to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10),
    };
  }

  async verify(user: UserDto, ids: string[]) {
    await this.assertRole(user, VERIFIERS);
    const res = await this.orders.update(
      { id: In(ids), status: 'delivered', verifiedAt: IsNull(), isDeleted: false },
      { verifiedAt: new Date(), verifiedByName: user.name ?? user.username, updatedBy: user.id },
    );
    return {
      message: this.i18n.commonTranslate('update_success'),
      data: { verified: res.affected ?? 0 },
    };
  }

  async schemes() {
    return {
      data: await this.schemeRepo.find({
        where: { isDeleted: false },
        order: { effectiveFrom: 'DESC', minSellOut: 'ASC' },
      }),
    };
  }

  async saveScheme(user: UserDto, dto: SaveBonusSchemeDto, id?: string) {
    await this.assertRole(user, LOCKERS);
    if (dto.effectiveTo && dto.effectiveTo < dto.effectiveFrom) this.err('date_range_invalid');
    if (id) {
      const r = await this.schemeRepo.update({ id, isDeleted: false }, {
        effectiveTo: null,
        ...dto,
        updatedBy: user.id,
      } as any);
      if (!r.affected) throw new NotFoundException();
      return { message: this.i18n.commonTranslate('update_success') };
    }
    await this.schemeRepo.insert({ ...dto, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  /** Tạm tính; tháng đã chốt thì trả số đã chốt. */
  async report(period: string) {
    const { from, to } = this.range(period);
    const locked = await this.bonuses.find({
      where: { period, isDeleted: false },
      relations: { distributor: true },
    });
    const totals: any[] = await this.orders.query(
      `SELECT o."distributorId", c.code, c.name,
              SUM(l."unitPrice" * (l.qty - l."returnedQty")) FILTER (WHERE o."verifiedAt" IS NOT NULL) AS verified,
              SUM(l."unitPrice" * (l.qty - l."returnedQty")) AS total
         FROM distributor_orders o JOIN distributor_order_lines l ON l."orderId" = o.id AND l."isDeleted" = false
         JOIN customers c ON c.id = o."distributorId"
        WHERE o."isDeleted" = false AND o.status = 'delivered' AND o."orderDate" BETWEEN $1 AND $2
        GROUP BY 1, 2, 3 ORDER BY c.name`,
      [from, to],
    );
    const schemes = (
      await this.schemeRepo.find({ where: { isDeleted: false, isActive: true } })
    ).filter(s => s.effectiveFrom <= to && (!s.effectiveTo || s.effectiveTo >= from));
    const done = new Map(locked.map(b => [b.distributorId, b]));
    const rows = totals.map(t => {
      const b = done.get(t.distributorId);
      const verified = Math.round(Number(t.verified ?? 0));
      const s = b ? null : pickBonusScheme(schemes, verified);
      const rate = b ? Number(b.ratePercent) : Number(s?.ratePercent ?? 0);
      return {
        distributorId: t.distributorId,
        code: t.code,
        name: t.name,
        totalSellOut: Math.round(Number(t.total)),
        verifiedSellOut: b ? Number(b.verifiedSellOut) : verified,
        schemeId: b?.schemeId ?? s?.id ?? null,
        ratePercent: rate,
        amount: b ? Number(b.amount) : Math.round((verified * rate) / 100),
        locked: !!b,
      };
    });
    return { data: { period, locked: locked.length > 0, rows } };
  }

  @DefTransaction()
  async lock(user: UserDto, period: string) {
    await this.assertRole(user, LOCKERS);
    const { data } = await this.report(period);
    if (data.locked) this.err('bonus_already_locked');
    const rows = data.rows.filter(r => r.schemeId && r.amount > 0);
    if (!rows.length) this.err('bonus_nothing_to_lock');
    await this.bonuses.insert(
      rows.map(r => ({
        distributorId: r.distributorId,
        period,
        schemeId: r.schemeId,
        verifiedSellOut: r.verifiedSellOut,
        ratePercent: r.ratePercent,
        amount: r.amount,
        approvedByName: user.name ?? user.username,
        createdBy: user.id,
      })) as any,
    );
    return { message: this.i18n.commonTranslate('update_success'), data: { count: rows.length } };
  }
}
