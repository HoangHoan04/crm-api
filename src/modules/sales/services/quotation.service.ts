import { vnDate } from '~/common/helpers/vn-date';
import { applyScope, inScope, scopeOf } from '~/common/helpers/scope.helper';
import { Injectable, NotFoundException } from '@nestjs/common';
import { In, LessThan } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { getRoleCodes } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContactEntity,
  CustomerEntity,
  OpportunityEntity,
  ProductEntity,
  QuotationEntity,
} from '~/entities';
import { DiscountApprovalRuleRepo, QuotationLineRepo, QuotationRepo } from '~/repositories';
import { LoyaltyService } from '../../engagement/services/loyalty.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NotificationService } from '../../notification/services/notification.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { QuotationFilterDto, SaveQuotationDto } from '../dto';
import {
  canApprove,
  computeDocument,
  requiredApprovalLevel,
  type ApprovalRule,
} from '../sales.rules';
import { PriceListService } from './price-list.service';
import { SalesLogService } from './sales-log.service';

const today = () => vnDate();
const DOC = 'quotation';
/** Trạng thái còn hiệu lực — chặn đóng thua cơ hội (QT-24). */
export const LIVE_QUOTATION_STATUSES = ['draft', 'pending', 'approved', 'sent'];

@Injectable()
export class QuotationService {
  constructor(
    private readonly repo: QuotationRepo,
    private readonly lineRepo: QuotationLineRepo,
    private readonly ruleRepo: DiscountApprovalRuleRepo,
    private readonly priceList: PriceListService,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
    private readonly log: SalesLogService,
    private readonly loyalty: LoyaltyService,
    private readonly notices: NotificationService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  async getOrFail(id: string): Promise<QuotationEntity> {
    const q = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!q) throw new NotFoundException(this.i18n.commonTranslate('quotation_not_found'));
    return q;
  }

  private rules(): Promise<ApprovalRule[]> {
    return this.ruleRepo.find({ where: { isDeleted: false }, order: { level: 'ASC' } }) as any;
  }

  private label(q: QuotationEntity) {
    return `${q.code} (lần ${q.revision})`;
  }

  /** Lấy khách/người phụ trách từ cơ hội nếu có; kiểm tra liên hệ thuộc khách. */
  private async resolveParties(dto: SaveQuotationDto, user: UserDto) {
    let customerId = dto.customerId;
    let ownerEmployeeId = user.employeeId;
    if (dto.opportunityId) {
      const opp = await this.repo.manager.findOne(OpportunityEntity, {
        where: { id: dto.opportunityId, isDeleted: false },
      });
      if (!opp) throw new NotFoundException(this.i18n.commonTranslate('opportunity_not_found'));
      if (opp.status !== 'open') this.err('opportunity_closed');
      if (customerId && customerId !== opp.customerId) this.err('quotation_customer_mismatch');
      customerId = opp.customerId;
      ownerEmployeeId = opp.ownerEmployeeId;
    }
    if (!customerId) this.err('quotation_customer_required');
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (!customer.isActive) this.err('customer_inactive');
    if (dto.contactId) {
      const c = await this.repo.manager.findOne(ContactEntity, {
        where: { id: dto.contactId, customerId, isDeleted: false },
      });
      if (!c) this.err('contact_not_of_customer');
    }
    return { customerId, ownerEmployeeId: ownerEmployeeId || customer.ownerEmployeeId };
  }

  isPastDue(q: QuotationEntity) {
    return q.validUntil < today();
  }

  /** Tính lại toàn bộ tiền từ dòng nhập + bảng giá (QT-28) + ma trận duyệt (QT-29). */
  private async build(dto: SaveQuotationDto, customerId: string, quoteDate: string) {
    const productIds = dto.lines.map(l => l.productId);
    const products = await this.repo.manager.find(ProductEntity, {
      where: { id: In(productIds), isDeleted: false },
    });
    const byId = new Map(products.map(p => [p.id, p]));
    for (const l of dto.lines) {
      const p = byId.get(l.productId);
      if (!p) this.err('product_not_found');
      if (!p.isActive) this.err('product_inactive');
    }
    const qtyBy = Object.fromEntries(dto.lines.map(l => [l.productId, l.qty]));
    const prices = await this.priceList.resolvePrices(customerId, productIds, quoteDate, qtyBy);
    const inputs = dto.lines.map(l => {
      const pr = prices[l.productId];
      const listPrice = l.listPrice ?? pr.listPrice;
      if (!(listPrice > 0)) this.err('price_missing');
      return {
        qty: l.qty,
        listPrice,
        lineDiscountPercent: l.lineDiscountPercent ?? 0,
        taxRate: l.taxRate ?? pr.taxRate,
        floorPrice: pr.floorPrice,
        unitCost: pr.unitCost,
      };
    });
    let totals = computeDocument(inputs, dto.orderDiscountPercent ?? 0);
    const redeem = await this.loyalty.quoteRedeem(customerId, dto.redeemPoints, totals.netAmount);
    if (redeem.points)
      totals = computeDocument(inputs, dto.orderDiscountPercent ?? 0, redeem.amount);
    const level = requiredApprovalLevel(
      totals.totalDiscountPercent,
      totals.belowFloor,
      await this.rules(),
    );
    const priceListId = Object.values(prices).find(p => p.priceListId)?.priceListId ?? null;
    return { totals, level, priceListId, byId, prices, redeemPoints: redeem.points };
  }

  private async writeLines(
    user: UserDto,
    quotationId: string,
    dto: SaveQuotationDto,
    built: Awaited<ReturnType<QuotationService['build']>>,
  ) {
    const now = new Date();
    await this.lineRepo.update(
      { quotationId, isDeleted: false },
      { isDeleted: true, deletedAt: now, deletedBy: user.id },
    );
    await this.lineRepo.insert(
      built.totals.lines.map((t, i) => {
        const l = dto.lines[i];
        const p = built.byId.get(l.productId)!;
        return this.lineRepo.create({
          id: uuidv4(),
          quotationId,
          lineNo: i + 1,
          productId: l.productId,
          description: l.description || p.name,
          uomCode: built.prices[l.productId].uomCode || p.uomCode,
          qty: t.qty,
          listPrice: t.listPrice,
          floorPrice: t.floorPrice ?? null,
          lineDiscountPercent: t.lineDiscountPercent,
          lineAmount: t.lineAmount,
          allocatedOrderDiscount: t.allocatedOrderDiscount,
          netAmount: t.netAmount,
          taxRate: t.taxRate,
          taxAmount: t.taxAmount,
          unitCost: t.unitCost ?? null,
          createdBy: user.id,
        });
      }),
    );
  }

  private headerFrom(built: Awaited<ReturnType<QuotationService['build']>>) {
    const t = built.totals;
    return {
      grossAmount: t.grossAmount,
      lineDiscountAmount: t.lineDiscountAmount,
      orderDiscountPercent: t.orderDiscountPercent,
      orderDiscountAmount: t.orderDiscountAmount,
      redeemPoints: built.redeemPoints,
      redeemAmount: t.redeemAmount,
      netAmount: t.netAmount,
      taxAmount: t.taxAmount,
      grandTotal: t.grandTotal,
      totalDiscountPercent: t.totalDiscountPercent,
      unitCostTotal: t.unitCostTotal,
      belowFloor: t.belowFloor,
      requiredApprovalLevel: built.level,
      priceListId: built.priceListId,
    };
  }

  /** Xem trước tiền và mức duyệt khi đang nhập, chưa lưu. */
  async preview(dto: SaveQuotationDto, user: UserDto) {
    const { customerId } = await this.resolveParties(dto, user);
    const built = await this.build(dto, customerId, dto.quoteDate || today());
    return { ...this.headerFrom(built), lines: built.totals.lines };
  }

  @DefTransaction()
  async create(user: UserDto, dto: SaveQuotationDto) {
    const quoteDate = dto.quoteDate || today();
    if (dto.validUntil < quoteDate) this.err('valid_until_before_quote_date');
    const { customerId, ownerEmployeeId } = await this.resolveParties(dto, user);
    const built = await this.build(dto, customerId, quoteDate);
    const q = this.repo.create({
      id: uuidv4(),
      code: await this.numberSeries.next('quotation'),
      revision: 1,
      opportunityId: dto.opportunityId ?? null,
      customerId,
      contactId: dto.contactId ?? null,
      ownerEmployeeId,
      quoteDate,
      validUntil: dto.validUntil,
      status: 'draft',
      note: dto.note,
      terms: dto.terms,
      ...this.headerFrom(built),
      createdBy: user.id,
    });
    await this.repo.insert(q);
    await this.writeLines(user, q.id, dto, built);
    await this.log.action(
      user,
      'QuotationEntity',
      q.id,
      'CREATE',
      `Tạo báo giá ${this.label(q)}`,
      {},
      { grandTotal: q.grandTotal },
    );
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: q.id, code: q.code, requiredApprovalLevel: built.level },
    };
  }

  /** QT-30: chỉ sửa khi còn nháp. Đã gửi thì phải tạo phiên bản mới. */
  @DefTransaction()
  async update(user: UserDto, id: string, dto: SaveQuotationDto) {
    const q = await this.getOrFail(id);
    if (q.status !== 'draft') this.err('quotation_not_draft');
    const quoteDate = dto.quoteDate || q.quoteDate;
    if (dto.validUntil < quoteDate) this.err('valid_until_before_quote_date');
    const { customerId } = await this.resolveParties(
      { ...dto, opportunityId: q.opportunityId ?? dto.opportunityId, customerId: q.customerId },
      user,
    );
    const built = await this.build(dto, customerId, quoteDate);
    await this.repo.update(id, {
      contactId: dto.contactId ?? null,
      quoteDate,
      validUntil: dto.validUntil,
      note: dto.note,
      terms: dto.terms,
      ...this.headerFrom(built),
      updatedBy: user.id,
    });
    await this.writeLines(user, id, dto, built);
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Sửa báo giá ${this.label(q)}`,
      { grandTotal: q.grandTotal },
      { grandTotal: built.totals.grandTotal },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Gửi duyệt. Mức 0 (nhân viên tự quyết) thì duyệt luôn. */
  @DefTransaction()
  async submit(user: UserDto, id: string, comment?: string) {
    const q = await this.getOrFail(id);
    if (q.status !== 'draft') this.err('quotation_not_draft');
    const lines = await this.lineRepo.count({ where: { quotationId: id, isDeleted: false } });
    if (!lines) this.err('quotation_no_lines');
    if (q.validUntil < today()) this.err('quotation_expired');
    const auto = q.requiredApprovalLevel === 0;
    await this.repo.update(id, {
      status: auto ? 'approved' : 'pending',
      approvedAt: auto ? new Date() : null,
      approvedBy: auto ? user.id : null,
      updatedBy: user.id,
    });
    await this.log.approval(user, DOC, id, 'submit', q.requiredApprovalLevel, comment);
    if (auto) await this.log.approval(user, DOC, id, 'approve', 0, 'Trong mức nhân viên tự quyết');
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      auto
        ? `Báo giá ${this.label(q)} trong mức tự quyết, tự duyệt`
        : `Gửi duyệt báo giá ${this.label(q)} (mức ${q.requiredApprovalLevel})`,
    );
    if (!auto) await this.notifyApprovers(user, q);
    return {
      message: this.i18n.commonTranslate(auto ? 'quotation_auto_approved' : 'quotation_submitted'),
      data: { status: auto ? 'approved' : 'pending' },
    };
  }

  private async assertApprover(user: UserDto, q: QuotationEntity) {
    const rules = await this.rules();
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!canApprove(q.requiredApprovalLevel, roles, rules, user.isAdmin))
      this.err('no_approve_permission');
    // QT-56: người lập hoặc người phụ trách không tự duyệt.
    if (user.isAdmin) return;
    if (q.createdBy === user.id || (user.employeeId && q.ownerEmployeeId === user.employeeId))
      this.err('self_approval_forbidden');
  }

  private notice(q: QuotationEntity, title: string, body?: string) {
    return { kind: 'approval' as const, title, body, refType: 'quotation', refId: q.id };
  }

  /** Báo cho các vai trò đủ mức duyệt. */
  private async notifyApprovers(user: UserDto, q: QuotationEntity) {
    const roles = (await this.rules())
      .filter(r => r.level === q.requiredApprovalLevel && r.approverRoleCode)
      .map(r => r.approverRoleCode!);
    await this.notices.toRoles(
      roles,
      this.notice(
        q,
        `Báo giá ${this.label(q)} chờ duyệt`,
        `Người gửi: ${user.name ?? user.username}`,
      ),
      user.id,
    );
  }

  @DefTransaction()
  async approve(user: UserDto, id: string, comment?: string) {
    const q = await this.getOrFail(id);
    if (q.status !== 'pending') this.err('quotation_not_pending');
    await this.assertApprover(user, q);
    await this.repo.update(id, {
      status: 'approved',
      approvedAt: new Date(),
      approvedBy: user.id,
      updatedBy: user.id,
    });
    await this.log.approval(user, DOC, id, 'approve', q.requiredApprovalLevel, comment);
    await this.log.action(user, 'QuotationEntity', id, 'UPDATE', `Duyệt báo giá ${this.label(q)}`);
    await this.notices.toEmployees(
      [q.ownerEmployeeId],
      this.notice(q, `Báo giá ${this.label(q)} đã được duyệt`, comment),
      user.id,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Người duyệt trả lại → về nháp để người bán sửa. */
  @DefTransaction()
  async returnToDraft(user: UserDto, id: string, comment: string) {
    const q = await this.getOrFail(id);
    if (q.status !== 'pending') this.err('quotation_not_pending');
    await this.assertApprover(user, q);
    await this.repo.update(id, { status: 'draft', updatedBy: user.id });
    await this.log.approval(user, DOC, id, 'reject', q.requiredApprovalLevel, comment);
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Trả lại báo giá ${this.label(q)}: ${comment}`,
    );
    await this.notices.toEmployees(
      [q.ownerEmployeeId],
      this.notice(q, `Báo giá ${this.label(q)} bị trả lại`, comment),
      user.id,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Người bán rút lại khi chưa gửi khách. */
  @DefTransaction()
  async recall(user: UserDto, id: string) {
    const q = await this.getOrFail(id);
    if (!['pending', 'approved'].includes(q.status)) this.err('quotation_cannot_recall');
    await this.repo.update(id, {
      status: 'draft',
      approvedAt: null,
      approvedBy: null,
      updatedBy: user.id,
    });
    await this.log.approval(user, DOC, id, 'recall', q.requiredApprovalLevel);
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Rút lại báo giá ${this.label(q)}`,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async markSent(user: UserDto, id: string) {
    const q = await this.getOrFail(id);
    if (q.status !== 'approved') this.err('quotation_not_approved');
    if (q.validUntil < today()) this.err('quotation_expired');
    await this.repo.update(id, { status: 'sent', sentAt: new Date(), updatedBy: user.id });
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Đã gửi báo giá ${this.label(q)} cho khách`,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-31: hết hạn thì không chấp nhận; QT-32: một cơ hội chỉ một báo giá được chấp nhận. */
  @DefTransaction()
  async accept(user: UserDto, id: string) {
    const q = await this.getOrFail(id);
    if (q.status !== 'sent') this.err('quotation_not_sent');
    if (q.validUntil < today()) {
      await this.repo.update(id, { status: 'expired', updatedBy: user.id });
      this.err('quotation_expired');
    }
    if (q.opportunityId) {
      const other = await this.repo.findOne({
        where: { opportunityId: q.opportunityId, status: 'accepted', isDeleted: false },
      });
      if (other) this.err('opportunity_has_accepted_quotation');
    }
    await this.repo.update(id, { status: 'accepted', acceptedAt: new Date(), updatedBy: user.id });
    if (q.opportunityId) {
      await this.repo.manager.update(
        OpportunityEntity,
        { id: q.opportunityId, status: 'open' },
        { amount: q.netAmount, updatedBy: user.id },
      );
    }
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Khách chấp nhận báo giá ${this.label(q)}`,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async reject(user: UserDto, id: string, reasonId?: string, comment?: string) {
    const q = await this.getOrFail(id);
    if (!['sent', 'approved'].includes(q.status)) this.err('quotation_not_sent');
    await this.repo.update(id, {
      status: 'rejected',
      rejectReasonId: reasonId ?? null,
      updatedBy: user.id,
    });
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Khách từ chối báo giá ${this.label(q)}${comment ? `: ${comment}` : ''}`,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-31: gia hạn báo giá đã gửi; gia hạn làm thay đổi cam kết nên ghi nhật ký. */
  @DefTransaction()
  async extend(user: UserDto, id: string, validUntil: string) {
    const q = await this.getOrFail(id);
    if (!['sent', 'expired', 'approved'].includes(q.status)) this.err('quotation_cannot_extend');
    if (validUntil < today() || validUntil < q.quoteDate) this.err('valid_until_before_quote_date');
    await this.repo.update(id, {
      validUntil,
      status: q.status === 'expired' ? 'sent' : q.status,
      updatedBy: user.id,
    });
    await this.log.action(
      user,
      'QuotationEntity',
      id,
      'UPDATE',
      `Gia hạn báo giá ${this.label(q)} đến ${validUntil}`,
      { validUntil: q.validUntil },
      { validUntil },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-30: tạo phiên bản mới (revision + 1) từ bản đã gửi/duyệt/hết hạn/bị từ chối; bản cũ thành superseded. */
  @DefTransaction()
  async revise(user: UserDto, id: string) {
    const q = await this.getOrFail(id);
    if (['draft', 'pending', 'accepted', 'superseded'].includes(q.status))
      this.err('quotation_cannot_revise');
    const latest = await this.repo.findOne({
      where: { code: q.code, isDeleted: false },
      order: { revision: 'DESC' },
    });
    if (latest && latest.id !== q.id) this.err('quotation_not_latest');
    const lines = await this.lineRepo.find({
      where: { quotationId: id, isDeleted: false },
      order: { lineNo: 'ASC' },
    });
    const copy = this.repo.create({
      ...q,
      id: uuidv4(),
      revision: q.revision + 1,
      supersedesId: q.id,
      status: 'draft',
      quoteDate: today(),
      validUntil: q.validUntil < today() ? today() : q.validUntil,
      approvedAt: null,
      approvedBy: null,
      sentAt: null,
      acceptedAt: null,
      rejectReasonId: null,
      createdBy: user.id,
      createdDate: undefined,
      updatedBy: null,
      updatedDate: undefined,
      version: undefined,
    });
    await this.repo.insert(copy);
    await this.lineRepo.insert(
      lines.map(l =>
        this.lineRepo.create({
          ...l,
          id: uuidv4(),
          quotationId: copy.id,
          createdBy: user.id,
          createdDate: undefined,
          updatedDate: undefined,
          updatedBy: null,
          version: undefined,
        }),
      ),
    );
    await this.repo.update(id, { status: 'superseded', updatedBy: user.id });
    await this.log.action(
      user,
      'QuotationEntity',
      copy.id,
      'CREATE',
      `Tạo phiên bản ${copy.revision} của báo giá ${q.code}`,
    );
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: copy.id, revision: copy.revision },
    };
  }

  async softDelete(user: UserDto, id: string) {
    const q = await this.getOrFail(id);
    if (q.status !== 'draft' || q.revision > 1) this.err('quotation_cannot_delete');
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    });
    await this.log.action(user, 'QuotationEntity', id, 'DELETE', `Xóa báo giá ${this.label(q)}`);
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  /** Báo giá đã gửi mà quá hạn thì chuyển expired (chạy khi đọc danh sách). */
  private async expireOverdue() {
    await this.repo.update(
      { status: 'sent', validUntil: LessThan(today()), isDeleted: false },
      { status: 'expired' },
    );
  }

  async findOne(id: string, user?: UserDto) {
    await this.expireOverdue();
    const q = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: {
        customer: true,
        contact: true,
        opportunity: true,
        ownerEmployee: true,
        priceList: true,
      },
    });
    if (!q) throw new NotFoundException(this.i18n.commonTranslate('quotation_not_found'));
    if (user && !(await inScope(this.repo.manager, user, (q as any).ownerEmployeeId)))
      throw new NotFoundException();
    const [lines, approvals, revisions, rules] = await Promise.all([
      this.lineRepo.find({
        where: { quotationId: id, isDeleted: false },
        relations: { product: true },
        order: { lineNo: 'ASC' },
      }),
      this.log.approvals(DOC, id),
      this.repo.find({
        where: { code: q.code, isDeleted: false },
        select: { id: true, revision: true, status: true, grandTotal: true, createdDate: true },
        order: { revision: 'DESC' },
      }),
      this.rules(),
    ]);
    const requiredRule = rules.find(r => r.level === q.requiredApprovalLevel);
    const margin =
      q.unitCostTotal != null && Number(q.netAmount) > 0
        ? Math.round(
            ((Number(q.netAmount) - Number(q.unitCostTotal)) / Number(q.netAmount)) * 10000,
          ) / 100
        : null;
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: {
        ...q,
        lines,
        approvals,
        revisions,
        requiredApprover: requiredRule?.name ?? null,
        marginPercent: margin,
      },
    };
  }

  async pagination(body: PaginationDto<QuotationFilterDto>, user: UserDto) {
    await this.expireOverdue();
    const { skip = 0, take = 20, where = {} as QuotationFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.customer', 'c')
      .leftJoinAndSelect('q.ownerEmployee', 'e')
      .where('q."isDeleted" = false');
    if (user) await applyScope(qb, this.repo.manager, user, 'q."ownerEmployeeId"');
    if (where.latestOnly !== false) {
      qb.andWhere(
        `q.revision = (SELECT MAX(q2.revision) FROM quotations q2 WHERE q2.code = q.code AND q2."isDeleted" = false)`,
      );
    }
    if (where.status) qb.andWhere('q.status = :status', { status: where.status });
    if (where.customerId) qb.andWhere('q."customerId" = :cid', { cid: where.customerId });
    if (where.opportunityId) qb.andWhere('q."opportunityId" = :oid', { oid: where.opportunityId });
    if (where.ownerEmployeeId)
      qb.andWhere('q."ownerEmployeeId" = :eid', { eid: where.ownerEmployeeId });
    if (where.keyword)
      qb.andWhere('(q.code ILIKE :kw OR c.name ILIKE :kw)', { kw: `%${where.keyword}%` });
    if (where.awaitingMyApproval) {
      const rules = await this.rules();
      const roles = await getRoleCodes(this.repo.manager, user.id);
      const levels = [...new Set(rules.map(r => r.level))].filter(l =>
        canApprove(l, roles, rules, user.isAdmin),
      );
      qb.andWhere(`q.status = 'pending'`).andWhere('q."requiredApprovalLevel" IN (:...levels)', {
        levels: levels.length ? levels : [-1],
      });
    }
    const [data, total] = await qb
      .orderBy('q.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  /** QT-24: còn báo giá hiệu lực thì không được đóng thua cơ hội. */
  async hasLiveQuotation(opportunityId: string) {
    const n = await this.repo.count({
      where: { opportunityId, status: In(LIVE_QUOTATION_STATUSES), isDeleted: false },
    });
    return n > 0;
  }
}
