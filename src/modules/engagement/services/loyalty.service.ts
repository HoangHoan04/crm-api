import { Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { LoyaltyLedgerRepo, LoyaltyProgramRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { AdjustPointsDto, SaveProgramDto } from '../dto';
import { consumeFifo, pointsFor } from '../engagement.rules';

const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
const addMonths = (ymd: string, m: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + m);
  return d.toISOString().slice(0, 10);
};
const SYSTEM = '00000000-0000-0000-0000-000000000000';

/**
 * Tích điểm (QT-50..52). Điểm ghi nhận khi đơn đã giao và thu đủ tiền; trả hàng thì trừ;
 * điểm có hạn, dùng lô gần hết hạn trước; đổi điểm là giảm giá.
 */
@Injectable()
export class LoyaltyService {
  constructor(
    private readonly programs: LoyaltyProgramRepo,
    private readonly ledger: LoyaltyLedgerRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  async activeProgram(date = vnDate()) {
    return this.programs
      .createQueryBuilder('p')
      .where('p."isDeleted" = false AND p."isActive" = true AND p."effectiveFrom" <= :d', {
        d: date,
      })
      .orderBy('p.effectiveFrom', 'DESC')
      .getOne();
  }

  async listPrograms() {
    return {
      data: await this.programs.find({
        where: { isDeleted: false },
        order: { effectiveFrom: 'DESC' },
      }),
    };
  }

  async saveProgram(user: UserDto, dto: SaveProgramDto, id?: string) {
    if (id) await this.programs.update(id, { ...dto, updatedBy: user.id });
    else {
      // Chương trình mới thay chương trình đang chạy: chương trình cũ kết thúc trước ngày áp dụng một ngày.
      await this.programs.query(
        `UPDATE loyalty_programs SET "effectiveTo" = (CAST($1 AS date) - 1)
          WHERE "isDeleted" = false AND "effectiveTo" IS NULL AND "effectiveFrom" < $1`,
        [dto.effectiveFrom],
      );
      await this.programs.insert({ ...dto, createdBy: user.id } as any);
    }
    return { message: this.i18n.commonTranslate(id ? 'update_success' : 'create_success') };
  }

  /** Tích điểm cho một chứng từ (đơn hàng hoặc hóa đơn quầy). Gọi lại không tích trùng. */
  async earn(
    customerId: string,
    preTaxAmount: number,
    refType: string,
    refId: string,
    note?: string,
  ) {
    const p = await this.activeProgram();
    if (!p) return 0;
    const exists = await this.ledger.count({
      where: { refType, refId, entryType: 'earn', isDeleted: false },
    });
    if (exists) return 0;
    const points = pointsFor(preTaxAmount, Number(p.amountPerPoint));
    if (points <= 0) return 0;
    await this.ledger.insert({
      customerId,
      programId: p.id,
      entryType: 'earn',
      points,
      remainingPoints: points,
      expiresAt: addMonths(vnDate(), p.expiryMonths),
      refType,
      refId,
      note,
      createdBy: SYSTEM,
    } as any);
    return points;
  }

  /** Trả hàng: trừ điểm tương ứng phần tiền trả lại (trừ vào lô còn điểm, gần hết hạn trước). */
  async reverse(
    customerId: string,
    preTaxAmount: number,
    refType: string,
    refId: string,
    note?: string,
  ) {
    const p = await this.activeProgram();
    if (!p) return 0;
    const want = pointsFor(preTaxAmount, Number(p.amountPerPoint));
    if (want <= 0) return 0;
    const lots = await this.openLots(customerId);
    const available = lots.reduce((s, l) => s + l.remaining, 0);
    const pts = Math.min(want, available);
    if (pts > 0) await this.consume(lots, pts);
    await this.ledger.insert({
      customerId,
      programId: p.id,
      entryType: 'reverse',
      points: -want,
      refType,
      refId,
      note,
      createdBy: SYSTEM,
    } as any);
    return want;
  }

  private async openLots(customerId: string) {
    const rows = await this.ledger
      .createQueryBuilder('l')
      .where(
        `l."customerId" = :c AND l."entryType" IN ('earn','adjust') AND l."remainingPoints" > 0 AND l."isDeleted" = false`,
        { c: customerId },
      )
      .andWhere('(l."expiresAt" IS NULL OR l."expiresAt" >= :d)', { d: vnDate() })
      .getMany();
    return rows.map(r => ({
      id: r.id,
      remaining: r.remainingPoints,
      expiresAt: r.expiresAt ?? null,
    }));
  }

  private async consume(
    lots: { id: string; remaining: number; expiresAt: string | null }[],
    points: number,
  ) {
    for (const t of consumeFifo(lots, points))
      await this.ledger.decrement({ id: t.id }, 'remainingPoints', t.points);
  }

  async balance(customerId: string) {
    const lots = await this.openLots(customerId);
    const p = await this.activeProgram();
    const points = lots.reduce((s, l) => s + l.remaining, 0);
    const soon = lots
      .filter(l => l.expiresAt && l.expiresAt <= addMonths(vnDate(), 1))
      .reduce((s, l) => s + l.remaining, 0);
    return {
      points,
      value: p ? points * Number(p.pointValue) : 0,
      pointValue: p ? Number(p.pointValue) : 0,
      expiringWithinMonth: soon,
    };
  }

  /** Đổi điểm thành giảm giá; trả về số tiền giảm (QT-52). */
  @DefTransaction()
  async redeem(customerId: string, points: number, refType: string, refId: string) {
    const p = await this.activeProgram();
    if (!p) this.err('loyalty_no_program');
    const lots = await this.openLots(customerId);
    try {
      await this.consume(lots, points);
    } catch {
      this.err('loyalty_not_enough_points');
    }
    await this.ledger.insert({
      customerId,
      programId: p!.id,
      entryType: 'redeem',
      points: -points,
      refType,
      refId,
      createdBy: SYSTEM,
    } as any);
    return points * Number(p!.pointValue);
  }

  async adjust(user: UserDto, dto: AdjustPointsDto) {
    const p = await this.activeProgram();
    if (!p) this.err('loyalty_no_program');
    if (dto.points > 0)
      await this.ledger.insert({
        customerId: dto.customerId,
        programId: p!.id,
        entryType: 'adjust',
        points: dto.points,
        remainingPoints: dto.points,
        expiresAt: addMonths(vnDate(), p!.expiryMonths),
        note: dto.note,
        createdBy: user.id,
      } as any);
    else {
      const lots = await this.openLots(dto.customerId);
      try {
        await this.consume(lots, -dto.points);
      } catch {
        this.err('loyalty_not_enough_points');
      }
      await this.ledger.insert({
        customerId: dto.customerId,
        programId: p!.id,
        entryType: 'adjust',
        points: dto.points,
        note: dto.note,
        createdBy: user.id,
      } as any);
    }
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async history(customerId: string, body: PaginationDto<object>) {
    const [data, total] = await this.ledger.findAndCount({
      where: { customerId, isDeleted: false },
      order: { createdDate: 'DESC' },
      skip: body.skip ?? 0,
      take: body.take ?? 20,
    });
    return { data, total, balance: await this.balance(customerId) };
  }

  /** Hết hạn điểm mỗi ngày lúc 1:10. */
  @Cron('10 1 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async expire() {
    if (process.env.LOYALTY_EXPIRE_DISABLED === 'true') return 0;
    const rows = await this.ledger
      .createQueryBuilder('l')
      .where(
        `l."entryType" IN ('earn','adjust') AND l."remainingPoints" > 0 AND l."expiresAt" < :d AND l."isDeleted" = false`,
        { d: vnDate() },
      )
      .getMany();
    for (const r of rows) {
      await this.ledger.insert({
        customerId: r.customerId,
        programId: r.programId,
        entryType: 'expire',
        points: -r.remainingPoints,
        refType: 'ledger',
        refId: r.id,
        createdBy: SYSTEM,
      } as any);
      await this.ledger.update(r.id, { remainingPoints: 0 });
    }
    return rows.length;
  }

  async getProgramOrFail(id: string) {
    const p = await this.programs.findOne({ where: { id } });
    if (!p) throw new NotFoundException();
    return p;
  }
}
