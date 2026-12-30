import { Injectable, NotFoundException } from '@nestjs/common';
import { buildXlsx } from '~/common/helpers/xlsx.helper';
import { DefTransaction } from '~/common/core/decorator';
import { inScope } from '~/common/helpers/scope.helper';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { scopeOf } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { SalesOrderEntity } from '~/entities';
import {
  CommissionEntryRepo,
  CommissionPeriodRepo,
  CommissionPolicyRepo,
  OrderCommissionSplitRepo,
} from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { hrmConfig, sendCommissions } from '../hrm-link';
import { SavePolicyDto, SaveSplitsDto } from '../dto';
import { commissionLines, periodRange, preTaxOf, validateSplits } from '../performance.rules';

const APPROVERS = ['GIAM_DOC', 'GD_KINH_DOANH'];
const dayBefore = (ymd: string) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * Hoa hồng (NV-11): tính trên tiền thu trước thuế, lúc thu tiền, chia theo tỷ lệ trên đơn.
 * Chính sách theo ngày xác nhận đơn (QT-55); kỳ đã khóa không sửa, phát sinh sau vào kỳ mở kế tiếp (QT-54).
 */
@Injectable()
export class CommissionService {
  constructor(
    private readonly policies: CommissionPolicyRepo,
    private readonly splits: OrderCommissionSplitRepo,
    private readonly periods: CommissionPeriodRepo,
    private readonly entries: CommissionEntryRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string, args?: any): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args));
  }

  // ---------- Chính sách ----------
  async listPolicies() {
    return {
      data: await this.policies.find({
        where: { isDeleted: false },
        order: { effectiveFrom: 'DESC' },
      }),
    };
  }

  /** Thêm chính sách: bản đang dùng hết hiệu lực vào hôm trước. */
  @DefTransaction()
  async savePolicy(user: UserDto, dto: SavePolicyDto) {
    const same = await this.policies.findOne({
      where: { effectiveFrom: dto.effectiveFrom, isDeleted: false },
    });
    if (same) {
      const used = await this.policies.query(
        `SELECT 1 FROM sales_orders WHERE "commissionPolicyId" = $1 LIMIT 1`,
        [same.id],
      );
      if (used.length) this.err('policy_in_use');
      await this.policies.update(same.id, { ...dto, updatedBy: user.id });
      return { message: this.i18n.commonTranslate('update_success') };
    }
    await this.policies
      .createQueryBuilder()
      .update()
      .set({ effectiveTo: dayBefore(dto.effectiveFrom) })
      .where(
        '"effectiveFrom" < :d AND ("effectiveTo" IS NULL OR "effectiveTo" >= :d) AND "isDeleted" = false',
        { d: dto.effectiveFrom },
      )
      .execute();
    await this.policies.insert({ ...dto, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async policyAt(date: string) {
    return this.policies
      .createQueryBuilder('p')
      .where(
        'p."isDeleted" = false AND p."effectiveFrom" <= :d AND (p."effectiveTo" IS NULL OR p."effectiveTo" >= :d)',
        { d: date },
      )
      .orderBy('p.effectiveFrom', 'DESC')
      .getOne();
  }

  /** Gọi khi đơn được xác nhận: chốt chính sách và chia mặc định cho người phụ trách. */
  async onOrderConfirmed(userId: string, order: SalesOrderEntity, date: string) {
    const p = await this.policyAt(date);
    await this.splits.manager.update(SalesOrderEntity, order.id, {
      commissionPolicyId: p?.id ?? null,
      commissionRate: p ? p.ratePercent : null,
    } as any);
    const has = await this.splits.count({ where: { salesOrderId: order.id, isDeleted: false } });
    if (!has)
      await this.splits.insert({
        salesOrderId: order.id,
        employeeId: order.ownerEmployeeId,
        sharePercent: 100,
        createdBy: userId,
      } as any);
  }

  async getSplits(user: UserDto, orderId: string) {
    const [o] = await this.splits.query(
      `SELECT "ownerEmployeeId" FROM sales_orders WHERE id = $1 AND "isDeleted" = false`,
      [orderId],
    );
    if (!o || !(await inScope(this.splits.manager, user, o.ownerEmployeeId)))
      this.err('order_not_found');
    return {
      data: await this.splits.find({
        where: { salesOrderId: orderId, isDeleted: false },
        relations: { employee: true },
      }),
    };
  }

  /** Đổi tỷ lệ chia (QT-53). Không đổi được phần đã vào kỳ khóa. */
  @DefTransaction()
  async saveSplits(user: UserDto, orderId: string, dto: SaveSplitsDto) {
    const bad = validateSplits(dto.splits);
    if (bad) this.err(bad);
    const roles = await getRoleCodes(this.splits.manager, user.id);
    if (!user.isAdmin && !['TRUONG_NHOM', ...APPROVERS].some(r => roles.has(r)))
      this.err('splits_manager_only');
    await this.splits.delete({ salesOrderId: orderId });
    for (const s of dto.splits)
      await this.splits.insert({ salesOrderId: orderId, ...s, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Kỳ ----------
  /** Các khoản thu chưa tính hoa hồng, đến hết kỳ. */
  private async pendingAllocations(to: string) {
    return this.entries.query(
      `SELECT a.id, a.amount, a."allocatedDate", i.subtotal, i.total, o.id AS "orderId", o.code AS "orderCode", o."commissionRate"
         FROM payment_allocations a
         JOIN invoices i ON i.id = a."invoiceId" AND i.kind = 'invoice'
         JOIN sales_orders o ON o.id = i."salesOrderId"
        WHERE a."isDeleted" = false AND a."allocatedDate" <= $1 AND o."commissionRate" IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM commission_entries e WHERE e."allocationId" = a.id AND e."isDeleted" = false)`,
      [to],
    );
  }

  private async compute(period: string) {
    const { to } = periodRange(period);
    const allocs: any[] = await this.pendingAllocations(to);
    const orderIds = [...new Set(allocs.map(a => a.orderId))];
    const splits = orderIds.length
      ? await this.splits.query(
          `SELECT * FROM order_commission_splits WHERE "salesOrderId" = ANY($1) AND "isDeleted" = false`,
          [orderIds],
        )
      : [];
    const lines: any[] = [];
    for (const a of allocs) {
      const sp = splits.filter((s: any) => s.salesOrderId === a.orderId);
      const base = preTaxOf(Number(a.amount), {
        subtotal: Number(a.subtotal),
        total: Number(a.total),
      });
      for (const l of commissionLines(
        base,
        Number(a.commissionRate),
        sp.map((s: any) => ({ employeeId: s.employeeId, sharePercent: Number(s.sharePercent) })),
      ))
        lines.push({
          allocationId: a.id,
          salesOrderId: a.orderId,
          orderCode: a.orderCode,
          allocatedDate: a.allocatedDate,
          baseAmount: Math.round(base * 100) / 100,
          ratePercent: Number(a.commissionRate),
          ...l,
        });
    }
    return lines;
  }

  private async getPeriod(period: string) {
    let p = await this.periods.findOne({ where: { period, isDeleted: false } });
    if (!p)
      p = await this.periods.save(
        this.periods.create({
          period,
          status: 'open',
          totalAmount: 0,
          createdBy: '00000000-0000-0000-0000-000000000000',
        }),
      );
    return p;
  }

  private async summarize(lines: { employeeId: string; amount: number }[]) {
    const ids = [...new Set(lines.map(l => l.employeeId))];
    const emps: { id: string; code: string; fullName: string }[] = ids.length
      ? await this.entries.query(`SELECT id, code, "fullName" FROM employees WHERE id = ANY($1)`, [
          ids,
        ])
      : [];
    return ids
      .map(id => ({
        employeeId: id,
        code: emps.find(e => e.id === id)?.code,
        name: emps.find(e => e.id === id)?.fullName,
        amount: lines.filter(l => l.employeeId === id).reduce((s, l) => s + l.amount, 0),
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  /** Xem trước kỳ (kỳ mở) hoặc số đã khóa. */
  async period(user: UserDto, period: string) {
    const p = await this.getPeriod(period);
    const scope = await scopeOf(this.entries.manager, user);
    let lines: any[];
    if (p.status === 'open') lines = await this.compute(period);
    else
      lines = await this.entries.query(
        `SELECT e.*, o.code AS "orderCode", a."allocatedDate" FROM commission_entries e JOIN sales_orders o ON o.id = e."salesOrderId" JOIN payment_allocations a ON a.id = e."allocationId"
          WHERE e."periodId" = $1 AND e."isDeleted" = false ORDER BY a."allocatedDate"`,
        [p.id],
      );
    lines = lines.map(l => ({ ...l, amount: Number(l.amount), baseAmount: Number(l.baseAmount) }));
    if (!scope.all) lines = lines.filter(l => scope.employeeIds.includes(l.employeeId));
    return {
      data: {
        ...p,
        preview: p.status === 'open',
        hrmReady: !!hrmConfig(),
        lines,
        byEmployee: await this.summarize(lines),
        total: lines.reduce((s, l) => s + l.amount, 0),
      },
    };
  }

  /** Khóa kỳ: ghi các dòng hoa hồng; kỳ trước phải đã khóa. */
  @DefTransaction()
  async lock(user: UserDto, period: string) {
    const roles = await getRoleCodes(this.entries.manager, user.id);
    if (!user.isAdmin && !APPROVERS.some(r => roles.has(r)) && !roles.has('KE_TOAN_CONG_NO'))
      this.err('commission_manager_only');
    const p = await this.getPeriod(period);
    if (p.status !== 'open') this.err('commission_period_locked');
    const earlierOpen = await this.periods
      .createQueryBuilder('x')
      .where(`x.period < :p AND x.status = 'open' AND x."isDeleted" = false`, { p: period })
      .getCount();
    if (earlierOpen) this.err('commission_earlier_open');
    const lines = await this.compute(period);
    for (const l of lines)
      await this.entries.insert({
        periodId: p.id,
        employeeId: l.employeeId,
        salesOrderId: l.salesOrderId,
        allocationId: l.allocationId,
        baseAmount: l.baseAmount,
        ratePercent: l.ratePercent,
        sharePercent: l.sharePercent,
        amount: l.amount,
        status: 'pending',
        createdBy: user.id,
      } as any);
    const total = lines.reduce((s, l) => s + l.amount, 0);
    await this.periods.update(p.id, {
      status: 'locked',
      lockedAt: new Date(),
      lockedByName: user.name,
      totalAmount: total,
      updatedBy: user.id,
    });
    return {
      message: this.i18n.commonTranslate('commission_locked'),
      data: { lines: lines.length, total },
    };
  }

  /** Nhân viên xác nhận hoặc khiếu nại dòng của mình. */
  async confirmMine(user: UserDto, period: string, dispute?: string) {
    const p = await this.getPeriod(period);
    if (p.status !== 'locked') this.err('commission_not_locked');
    if (!user.employeeId) this.err('employee_required');
    await this.entries.update(
      { periodId: p.id, employeeId: user.employeeId, isDeleted: false },
      { status: dispute ? 'disputed' : 'confirmed', disputeNote: dispute ?? (null as any) },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Quản lý duyệt kỳ; không duyệt khi còn khiếu nại; không duyệt nếu mình có hoa hồng trong kỳ (QT-56). */
  async approve(user: UserDto, period: string) {
    const roles = await getRoleCodes(this.entries.manager, user.id);
    if (!user.isAdmin && !APPROVERS.some(r => roles.has(r))) this.err('commission_manager_only');
    const p = await this.getPeriod(period);
    if (p.status !== 'locked') this.err('commission_not_locked');
    if (
      await this.entries.count({ where: { periodId: p.id, status: 'disputed', isDeleted: false } })
    )
      this.err('commission_has_dispute');
    if (
      user.employeeId &&
      (await this.entries.count({
        where: { periodId: p.id, employeeId: user.employeeId, isDeleted: false },
      }))
    )
      this.err('self_approval_forbidden');
    await this.periods.update(p.id, {
      status: 'approved',
      approvedAt: new Date(),
      approvedByName: user.name,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Tệp chuyển bảng lương (CSV). */
  async exportExcel(period: string) {
    const p = await this.getPeriod(period);
    if (p.status !== 'approved' && p.status !== 'exported') this.err('commission_not_approved');
    const rows: any[] = await this.entries.query(
      `SELECT emp.code, emp."fullName", SUM(e.amount) AS amount FROM commission_entries e JOIN employees emp ON emp.id = e."employeeId"
        WHERE e."periodId" = $1 AND e."isDeleted" = false GROUP BY emp.code, emp."fullName" ORDER BY emp.code`,
      [p.id],
    );
    await this.periods.update(p.id, { status: 'exported' });
    const content = await buildXlsx(
      `Hoa hồng ${period}`,
      [
        { header: 'Mã NV', key: 'code', width: 14 },
        { header: 'Họ tên', key: 'fullName', width: 28 },
        { header: 'Kỳ', key: 'period', width: 12 },
        { header: 'Hoa hồng', key: 'amount', width: 18, type: 'money' },
      ],
      rows.map(r => ({ ...r, period, amount: Math.round(Number(r.amount)) })),
    );
    return { data: { filename: `hoa-hong-${period}.xlsx`, encoding: 'base64', content } };
  }

  /** H-09: chuyển hoa hồng đã duyệt sang bảng lương HRM; gửi lại thì HRM thay số cũ của kỳ. */
  async sendToHrm(user: UserDto, period: string) {
    const roles = await getRoleCodes(this.entries.manager, user.id);
    if (!user.isAdmin && !APPROVERS.some(r => roles.has(r)) && !roles.has('KE_TOAN_CONG_NO'))
      this.err('commission_manager_only');
    const cfg = hrmConfig();
    if (!cfg) this.err('hrm_not_configured');
    const p = await this.getPeriod(period);
    if (p.status !== 'approved' && p.status !== 'exported') this.err('commission_not_approved');
    const rows: any[] = await this.entries.query(
      `SELECT emp.code, emp.email, u."coreUserId", e.base, e.amount
         FROM (SELECT "employeeId", SUM("baseAmount") AS base, SUM(amount) AS amount FROM commission_entries
                WHERE "periodId" = $1 AND "isDeleted" = false GROUP BY "employeeId") e
         JOIN employees emp ON emp.id = e."employeeId"
         LEFT JOIN LATERAL (SELECT "coreUserId" FROM users WHERE "employeeId" = emp.id AND "isDeleted" = false
                             AND "coreUserId" IS NOT NULL LIMIT 1) u ON true
        ORDER BY emp.code`,
      [p.id],
    );
    if (!rows.length) this.err('commission_empty');
    let data: Awaited<ReturnType<typeof sendCommissions>>;
    try {
      data = await sendCommissions(
        cfg,
        period,
        rows.map(r => ({
          coreUserId: r.coreUserId ?? undefined,
          employeeCode: r.code,
          email: r.email || undefined,
          reference: period,
          baseAmount: Math.round(Number(r.base)),
          amount: Math.round(Number(r.amount)),
        })),
      );
    } catch (e: any) {
      this.err('hrm_send_failed', { reason: e.message });
    }
    await this.periods.update(p.id, {
      status: 'exported',
      hrmSentAt: new Date(),
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('hrm_sent'), data };
  }

  async listPeriods() {
    return {
      data: await this.periods.find({
        where: { isDeleted: false },
        order: { period: 'DESC' },
        take: 24,
      }),
    };
  }

  async getPolicyOrFail(id: string) {
    const p = await this.policies.findOne({ where: { id } });
    if (!p) throw new NotFoundException();
    return p;
  }
}
