import { vnDate } from '~/common/helpers/vn-date';
import { Injectable, NotFoundException } from '@nestjs/common';
import { LessThanOrEqual } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { CRM_ROLES, getRoleCodes } from '~/common/helpers';
import { customerInScope } from '~/common/helpers/scope.helper';
import { COUNTED_INVOICE } from '~/modules/finance/finance.rules';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { CustomerCreditEntity, CustomerEntity, SalesOrderEntity } from '~/entities';
import { CustomerCreditRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { SetCreditDto } from '../dto';
import { round2 } from '../sales.rules';
import { SalesLogService } from './sales-log.service';

/** Trạng thái đơn còn tính vào dư nợ dự kiến (chưa xuất hóa đơn đủ). */
export const EXPOSURE_STATUSES = ['confirmed', 'in_progress', 'on_hold', 'completed'];

const today = () => vnDate();

@Injectable()
export class CustomerCreditService {
  constructor(
    private readonly repo: CustomerCreditRepo,
    private readonly i18n: I18nCustomService,
    private readonly log: SalesLogService,
  ) {}

  /** Hạn mức đang hiệu lực: dòng có effectiveFrom gần nhất ≤ hôm nay. */
  current(customerId: string, date = today()): Promise<CustomerCreditEntity | null> {
    return this.repo.findOne({
      where: { customerId, isDeleted: false, effectiveFrom: LessThanOrEqual(date) },
      order: { effectiveFrom: 'DESC' },
    });
  }

  /**
   * Dư nợ dự kiến của các đơn đã xác nhận nhưng chưa xuất hóa đơn đủ.
   * CRM chưa nhận hóa đơn/thu tiền từ Kế toán nên tạm tính theo tổng tiền đơn; khi tích hợp sẽ trừ phần đã thu.
   */
  /**
   * Nợ dự kiến (QT-33) = phần chưa lập hóa đơn của đơn đang mở
   *   + hóa đơn còn phải thu (kể cả đề nghị chưa lập số)
   *   − tiền khách trả trước / tiền cọc chưa gắn hóa đơn.
   * Ví dụ tài liệu: nợ 150tr + đơn 278.124.000 − cọc 83.437.200 = 344.686.800.
   */
  async openExposure(customerId: string, excludeOrderId?: string): Promise<number> {
    const params: unknown[] = [customerId, EXPOSURE_STATUSES];
    let exclude = '';
    if (excludeOrderId) {
      params.push(excludeOrderId);
      exclude = 'AND o.id <> $3';
    }
    const [r] = await this.repo.manager.query(
      `SELECT
         (SELECT COALESCE(SUM((l."netAmount" + l."taxAmount") *
                   GREATEST(CASE WHEN o.status = 'closed' THEN l."deliveredQty" ELSE l.qty END - l."billedQty", 0) / NULLIF(l.qty, 0)), 0)
            FROM sales_orders o JOIN sales_order_lines l ON l."salesOrderId" = o.id AND l."isDeleted" = false
           WHERE o."customerId" = $1 AND o."isDeleted" = false AND (o.status = ANY($2) OR o.status = 'closed') ${exclude}) AS unbilled,
         (SELECT COALESCE(SUM(i.total - i."paidAmount" - i."creditedAmount"), 0) FROM invoices i
           WHERE i."customerId" = $1 AND i.kind = 'invoice' AND i.status IN ('requested','issued','partially_paid') AND ${COUNTED_INVOICE} AND i."isDeleted" = false) AS invoiced,
         (SELECT COALESCE(SUM(p."unallocatedAmount"), 0) FROM payments p
           WHERE p."customerId" = $1 AND p.status = 'posted' AND p."isDeleted" = false) AS prepaid`,
      params,
    );
    return round2(Number(r.unbilled) + Number(r.invoiced) - Number(r.prepaid));
  }

  async summary(customerId: string, user?: UserDto) {
    if (user && !(await customerInScope(this.repo.manager, user, customerId)))
      throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    const [credit, exposure] = await Promise.all([
      this.current(customerId),
      this.openExposure(customerId),
    ]);
    const history = await this.repo.find({
      where: { customerId, isDeleted: false },
      order: { effectiveFrom: 'DESC' },
    });
    return {
      credit,
      exposure,
      available: credit ? round2(Number(credit.creditLimit) - exposure) : null,
      history,
    };
  }

  /** QT-19: chỉ kế toán công nợ/giám đốc đặt hạn mức; người phụ trách khách không tự đặt cho khách mình. */
  @DefTransaction()
  async set(user: UserDto, customerId: string, dto: SetCreditDto) {
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!user.isAdmin && !roles.has(CRM_ROLES.CREDIT) && !roles.has(CRM_ROLES.DIRECTOR))
      throw new BusinessException(this.i18n.commonTranslate('no_credit_permission'));
    if (user.employeeId && user.employeeId === customer.ownerEmployeeId)
      throw new BusinessException(this.i18n.commonTranslate('owner_cannot_set_credit'));
    const effectiveFrom = dto.effectiveFrom || today();
    const existing = await this.repo.findOne({
      where: { customerId, effectiveFrom, isDeleted: false },
    });
    const data = {
      creditLimit: dto.creditLimit,
      maxOverdueDays: dto.maxOverdueDays ?? 0,
      controlLevel: dto.controlLevel,
      approvedBy: user.id,
    };
    if (existing) await this.repo.update(existing.id, { ...data, updatedBy: user.id });
    else
      await this.repo.insert(
        this.repo.create({ ...data, customerId, effectiveFrom, createdBy: user.id }),
      );
    await this.log.action(
      user,
      'CustomerEntity',
      customerId,
      'UPDATE',
      `Đặt hạn mức nợ ${dto.creditLimit.toLocaleString('vi-VN')} từ ${effectiveFrom}`,
      existing ?? {},
      data,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
