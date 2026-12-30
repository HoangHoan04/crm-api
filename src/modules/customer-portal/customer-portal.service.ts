import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { vnDate } from '~/common/helpers';
import { customerInScope } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { TicketEntity } from '~/entities';
import { CustomerRepo } from '~/repositories';
import { PortalPurchaseDto } from '../channel/dto';
import { PortalService } from '../channel/services/portal.service';
import { PaymentQrService } from '../finance/services/payment-qr.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NotificationService } from '../notification/services/notification.service';
import { SalesOrderService } from '../sales/services/sales-order.service';
import { CsatDto } from '../support/dto';
import { TicketService } from '../support/services/ticket.service';
import { PortalTicketDto } from './portal.dto';

export const CUSTOMER_ROLE = 'KH_PORTAL';
/** Số yêu cầu và đơn tối đa một khách tự gửi trong 24 giờ. */
const DAILY_LIMIT = 20;
/** Đơn nháp nhân viên đang soạn chưa phải đơn của khách; đơn khách tự gửi thì luôn thấy. */
const VISIBLE_ORDER = `o."isDeleted" = false AND (o.status <> 'draft'
  OR o."createdBy" IN (SELECT u.id FROM users u WHERE u."customerId" = o."customerId"))`;

/**
 * K-14: cổng khách hàng. Mã khách luôn lấy từ tài khoản đang đăng nhập, không nhận từ trình duyệt.
 * Không trả giá vốn, ghi chú nội bộ, lý do giữ đơn hay thông tin của khách khác.
 */
@Injectable()
export class CustomerPortalService {
  constructor(
    private readonly customers: CustomerRepo,
    private readonly accounts: PortalService,
    private readonly orders: SalesOrderService,
    private readonly qr: PaymentQrService,
    private readonly tickets: TicketService,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }
  private missing(key: string): never {
    throw new NotFoundException(this.i18n.commonTranslate(key));
  }

  // ---------- Tài khoản (nhân viên công ty dùng) ----------

  private async isDistributor(customerId: string) {
    const [r] = await this.customers.query(
      `SELECT 1 FROM distributor_profiles WHERE "customerId" = $1 AND "isDeleted" = false`,
      [customerId],
    );
    return !!r;
  }

  private async assertManaged(user: UserDto, customerId: string) {
    const c = await this.customers.findOne({ where: { id: customerId, isDeleted: false } });
    if (!c || !(await customerInScope(this.customers.manager, user, customerId)))
      this.missing('customer_not_found');
    if (await this.isDistributor(customerId)) this.err('portal_use_distributor');
    return c;
  }

  async listAccounts(user: UserDto, customerId: string) {
    if (!(await customerInScope(this.customers.manager, user, customerId)))
      this.missing('customer_not_found');
    // Nhà phân phối cấp tài khoản ở trang riêng.
    if (await this.isDistributor(customerId)) return { data: null };
    const data = await this.customers.query(
      `SELECT id, username, "isActive", "createdDate", "mustChangePassword" FROM users
        WHERE "customerId" = $1 AND "isDeleted" = false ORDER BY "createdDate"`,
      [customerId],
    );
    return { data };
  }

  async createAccount(user: UserDto, customerId: string, username: string) {
    const c = await this.assertManaged(user, customerId);
    if (!c.isActive) this.err('customer_inactive');
    return this.accounts.issueAccount(user, customerId, username, CUSTOMER_ROLE);
  }

  async resetPassword(user: UserDto, userId: string) {
    await this.assertManaged(user, (await this.accounts.portalUser(userId)).customerId!);
    return this.accounts.renewPassword(user, userId);
  }

  async toggleAccount(user: UserDto, userId: string) {
    await this.assertManaged(user, (await this.accounts.portalUser(userId)).customerId!);
    return this.accounts.flipAccount(user, userId);
  }

  // ---------- Khách dùng ----------

  private async mine(user: UserDto) {
    const c =
      user.customerId &&
      (await this.customers.findOne({
        where: { id: user.customerId, isDeleted: false, isActive: true },
      }));
    if (!c) throw new ForbiddenException('Chỉ dành cho tài khoản khách hàng còn hiệu lực');
    return c;
  }

  async me(user: UserDto) {
    const c = await this.mine(user);
    const [due] = await this.customers.query(
      `SELECT COALESCE(SUM(total - "paidAmount" - "creditedAmount"),0) AS total,
              COALESCE(SUM(total - "paidAmount" - "creditedAmount") FILTER (WHERE "dueDate" < $2),0) AS overdue
         FROM invoices WHERE "customerId" = $1 AND kind = 'invoice' AND status IN ('issued','partially_paid') AND "isDeleted" = false`,
      [c.id, vnDate()],
    );
    const [owner] = await this.customers.query(
      `SELECT "fullName", phone, email FROM employees WHERE id = $1 AND "isDeleted" = false`,
      [c.ownerEmployeeId ?? null],
    );
    return {
      data: {
        code: c.code,
        name: c.name,
        address: c.address,
        isDistributor: await this.isDistributor(c.id),
        debt: Number(due.total),
        overdue: Number(due.overdue),
        owner: owner ?? null,
      },
    };
  }

  private async paged(
    body: PaginationDto<object>,
    columns: string,
    from: string,
    order: string,
    params: unknown[],
  ) {
    const take = Math.min(Math.max(Number(body.take) || 20, 1), 100);
    const skip = Math.max(Number(body.skip) || 0, 0);
    const n = params.length;
    const data = await this.customers.query(
      `SELECT ${columns} FROM ${from} ORDER BY ${order} LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, take, skip],
    );
    const [{ total }] = await this.customers.query(
      `SELECT COUNT(*)::int AS total FROM ${from}`,
      params,
    );
    return { data, total };
  }

  async orderList(user: UserDto, body: PaginationDto<object>) {
    const c = await this.mine(user);
    return this.paged(
      body,
      `o.id, o.code, o."orderDate"::text AS "orderDate", o."expectedDeliveryDate"::text AS "expectedDeliveryDate", o.status, o."deliveryStatus", o."grandTotal"`,
      `sales_orders o WHERE o."customerId" = $1 AND ${VISIBLE_ORDER}`,
      `o."createdDate" DESC, o.id`,
      [c.id],
    );
  }

  private async orderOf(customerId: string, id: string) {
    const [o] = await this.customers.query(
      `SELECT o.id, o.code, o."orderDate"::text AS "orderDate", o."expectedDeliveryDate"::text AS "expectedDeliveryDate", o.status, o."deliveryStatus", o."shipToAddress",
              o."netAmount", o."discountAmount", o."taxAmount", o."grandTotal"
         FROM sales_orders o WHERE o.id = $1 AND o."customerId" = $2 AND ${VISIBLE_ORDER}`,
      [id, customerId],
    );
    if (!o) this.missing('order_not_found');
    const lines = await this.customers.query(
      `SELECT l.id, l."productId", l.description, l."uomCode", l.qty, l."deliveredQty", l."unitPrice", l."netAmount", l."taxRate",
              (p."isActive" AND NOT p."isDeleted") AS available
         FROM sales_order_lines l JOIN products p ON p.id = l."productId"
        WHERE l."salesOrderId" = $1 AND l."isDeleted" = false ORDER BY l."lineNo"`,
      [id],
    );
    return { ...o, lines } as { id: string; code: string; lines: { productId: string }[] };
  }

  async orderDetail(user: UserDto, id: string) {
    const c = await this.mine(user);
    return { data: await this.orderOf(c.id, id) };
  }

  /** Đặt lại từ đơn cũ: tạo đơn nháp theo giá hiện hành, nhân viên phụ trách kiểm tra rồi xác nhận. */
  async reorder(user: UserDto, id: string, dto: PortalPurchaseDto) {
    const c = await this.mine(user);
    if (!c.ownerEmployeeId) this.err('portal_no_owner');
    const old = await this.orderOf(c.id, id);
    const known = new Set(old.lines.map(l => l.productId));
    if (dto.lines.some(l => !known.has(l.productId))) this.err('portal_not_in_order');
    await this.limit(
      `SELECT COUNT(*)::int AS n FROM sales_orders WHERE "customerId" = $1 AND "createdDate" > now() - interval '1 day'
          AND "createdBy" IN (SELECT id FROM users WHERE "customerId" = $1)`,
      c.id,
    );
    const r = await this.orders.create(
      { ...user, employeeId: undefined },
      {
        customerId: c.id,
        expectedDeliveryDate: dto.expectedDeliveryDate,
        shipToAddress: dto.shipToAddress,
        note: `[Khách đặt lại từ đơn ${old.code}] ${dto.note ?? ''}`.trim(),
        lines: dto.lines.map(l => ({ productId: l.productId, qty: l.qty })),
      },
    );
    await this.notices.toEmployees([c.ownerEmployeeId], {
      kind: 'order',
      title: `${c.name} đặt hàng trên cổng`,
      body: `Đơn ${r.data.code} đang chờ kiểm tra và xác nhận`,
      refType: 'sales_order',
      refId: r.data.id,
    });
    return r;
  }

  private async limit(sql: string, customerId: string) {
    const [{ n }] = await this.customers.query(sql, [customerId]);
    if (n >= DAILY_LIMIT) this.err('portal_too_many_requests');
  }

  async invoiceList(user: UserDto, body: PaginationDto<object>) {
    const c = await this.mine(user);
    return this.paged(
      body,
      `id, code, "invoiceNo", "invoiceSymbol", "invoiceDate"::text AS "invoiceDate", "dueDate"::text AS "dueDate", kind, status, total, "paidAmount",
       CASE WHEN kind = 'invoice' THEN total - "paidAmount" - "creditedAmount" ELSE 0 END AS outstanding`,
      `invoices WHERE "customerId" = $1 AND "isDeleted" = false AND status IN ('issued','partially_paid','paid')`,
      `invoices."invoiceDate" DESC NULLS LAST, "createdDate" DESC, id`,
      [c.id],
    );
  }

  async invoiceQr(user: UserDto, id: string) {
    const c = await this.mine(user);
    return this.qr.forOwner(c.id, id);
  }

  async warranties(user: UserDto, body: PaginationDto<object>) {
    const c = await this.mine(user);
    return this.paged(
      body,
      `w.id, w."serialNo", p.name AS "productName", w."deliveredDate"::text AS "deliveredDate", w."expiresAt"::text AS "expiresAt", w."expiresAt" >= '${vnDate()}' AS valid,
       (SELECT json_agg(json_build_object('code', x.code, 'status', x.status, 'receivedAt', x."receivedAt",
                 'inWarranty', x."inWarranty", 'repairFee', x."repairFee", 'returnedAt', x."returnedAt") ORDER BY x."receivedAt" DESC)
          FROM warranty_claims x WHERE x."warrantyId" = w.id AND x."isDeleted" = false) AS claims`,
      `warranties w JOIN products p ON p.id = w."productId" WHERE w."customerId" = $1 AND w."isDeleted" = false`,
      `w."expiresAt" DESC, w.id`,
      [c.id],
    );
  }

  async ticketList(user: UserDto, body: PaginationDto<object>) {
    const c = await this.mine(user);
    return this.paged(
      body,
      `id, code, subject, "ticketType", status, "createdDate", "waitingFor", "csatScore"`,
      `tickets WHERE "customerId" = $1 AND "isDeleted" = false`,
      `"createdDate" DESC, id`,
      [c.id],
    );
  }

  private async ticketOf(user: UserDto, id: string) {
    const c = await this.mine(user);
    const t = await this.customers.manager.findOne(TicketEntity, {
      where: { id, customerId: c.id, isDeleted: false },
    });
    if (!t) this.missing('ticket_not_found');
    return t;
  }

  /** Chỉ trả phần trao đổi với khách; ghi chú nội bộ và nhật ký hệ thống không ra ngoài. */
  async ticketDetail(user: UserDto, id: string) {
    const t = await this.ticketOf(user, id);
    const comments = await this.customers.query(
      `SELECT id, kind, body, "authorName", "createdDate" FROM ticket_comments
        WHERE "ticketId" = $1 AND "isDeleted" = false AND kind IN ('reply','auto','customer') ORDER BY "createdDate"`,
      [id],
    );
    return {
      data: {
        id: t.id,
        code: t.code,
        subject: t.subject,
        description: t.description,
        ticketType: t.ticketType,
        status: t.status,
        waitingFor: t.waitingFor,
        createdDate: t.createdDate,
        resolvedAt: t.resolvedAt,
        csatScore: t.csatScore,
        comments,
      },
    };
  }

  async createTicket(user: UserDto, dto: PortalTicketDto) {
    const c = await this.mine(user);
    await this.limit(
      `SELECT COUNT(*)::int AS n FROM tickets WHERE "customerId" = $1 AND channel = 'portal' AND "createdDate" > now() - interval '1 day'`,
      c.id,
    );
    if (dto.salesOrderId) await this.orderOf(c.id, dto.salesOrderId);
    let goods: { productId?: string; serialNo?: string } = {};
    if (dto.warrantyId) {
      const [w] = await this.customers.query(
        `SELECT "productId", "serialNo" FROM warranties WHERE id = $1 AND "customerId" = $2 AND "isDeleted" = false`,
        [dto.warrantyId, c.id],
      );
      if (!w) this.missing('warranty_not_found');
      goods = { productId: w.productId, serialNo: String(w.serialNo).slice(0, 50) };
    }
    const r = await this.tickets.create(user, {
      customerId: c.id,
      salesOrderId: dto.salesOrderId,
      ...goods,
      ticketType: dto.ticketType,
      channel: 'portal',
      priority: 'normal',
      subject: dto.subject,
      description: dto.description,
    });
    const notice = {
      kind: 'ticket' as const,
      title: `${c.name} gửi yêu cầu ${r.data.code}`,
      body: dto.subject,
      refType: 'ticket',
      refId: r.data.id,
    };
    await this.notices.toRoles(['CSKH'], notice);
    await this.notices.toEmployees([c.ownerEmployeeId], notice);
    return r;
  }

  /** Khách viết thêm; phiếu đã giải quyết còn trong hạn thì mở lại. */
  async reply(user: UserDto, id: string, body: string) {
    const t = await this.ticketOf(user, id);
    if (['resolved', 'closed'].includes(t.status))
      await this.tickets.reopen(user, id, 'Khách phản hồi thêm trên cổng');
    const r = await this.tickets.comment(user, id, 'customer', body);
    const notice = {
      kind: 'ticket' as const,
      title: `Khách trả lời phiếu ${t.code}`,
      body: body.slice(0, 200),
      refType: 'ticket',
      refId: id,
    };
    if (t.assigneeEmployeeId) await this.notices.toEmployees([t.assigneeEmployeeId], notice);
    else await this.notices.toRoles(['CSKH'], notice);
    return r;
  }

  async rate(user: UserDto, id: string, dto: CsatDto) {
    const t = await this.ticketOf(user, id);
    if (t.csatScore) this.err('ticket_already_rated');
    return this.tickets.csat(user, id, dto);
  }
}
