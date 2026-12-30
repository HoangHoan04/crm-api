import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { vnDate } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { ProductEntity, RoleEntity, UserRoleEntity, UserTokenEntity } from '~/entities';
import { DistributorProfileRepo, UserRepo } from '~/repositories';
import { generateTempPassword } from '../../employee/employee.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NotificationService } from '../../notification/services/notification.service';
import { CustomerCreditService } from '../../sales/services/customer-credit.service';
import { PriceListService } from '../../sales/services/price-list.service';
import { SalesOrderService } from '../../sales/services/sales-order.service';
import { suggestReplenishment } from '../channel.rules';
import {
  CreatePortalAccountDto,
  DistributorOrderFilterDto,
  DistributorReturnDto,
  PortalPurchaseDto,
  PortalSellOutDto,
} from '../dto';
import { DistributorService } from './distributor.service';

const PORTAL_ROLE = 'NPP_PORTAL';
/** Số ngày bán gần nhất dùng để tính tốc độ bán ra. */
const VELOCITY_DAYS = 30;

/**
 * Cổng nhà phân phối. Mã nhà phân phối luôn lấy từ tài khoản đang đăng nhập, không nhận từ trình duyệt;
 * xem được dữ liệu của mình và cấp dưới, chỉ thao tác trên dữ liệu của mình (QT-83).
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly profiles: DistributorProfileRepo,
    private readonly users: UserRepo,
    private readonly distributors: DistributorService,
    private readonly credit: CustomerCreditService,
    private readonly prices: PriceListService,
    private readonly orders: SalesOrderService,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  // ---------- Tài khoản (nhân viên công ty dùng) ----------

  private async assertDistributor(customerId: string) {
    if (!(await this.profiles.count({ where: { customerId, isDeleted: false } })))
      throw new NotFoundException(this.i18n.commonTranslate('distributor_not_found'));
  }

  async accounts(customerId: string) {
    await this.assertDistributor(customerId);
    const data = await this.users.find({
      where: { customerId, isDeleted: false },
      select: {
        id: true,
        username: true,
        isActive: true,
        createdDate: true,
        mustChangePassword: true,
      },
      order: { createdDate: 'ASC' },
    });
    return { data };
  }

  async createAccount(user: UserDto, customerId: string, dto: CreatePortalAccountDto) {
    await this.assertDistributor(customerId);
    return this.issueAccount(user, customerId, dto.username, PORTAL_ROLE);
  }

  /** Mật khẩu tạm chỉ hiện một lần; người dùng phải đổi ở lần đăng nhập đầu. */
  @DefTransaction()
  async issueAccount(user: UserDto, customerId: string, name: string, roleCode: string) {
    const username = name.trim().toLowerCase();
    const taken = await this.users
      .createQueryBuilder('u')
      .where('LOWER(u.username) = :u', { u: username })
      .getCount();
    if (taken) this.err('username_existing');
    const role = await this.users.manager.findOne(RoleEntity, {
      where: { code: roleCode, isDeleted: false },
    });
    if (!role) this.err('portal_role_missing');
    const id = uuidv4();
    const tempPassword = generateTempPassword();
    await this.users.insert(
      this.users.create({
        id,
        username,
        password: tempPassword,
        mustChangePassword: true,
        isActive: true,
        isAdmin: false,
        customerId,
        createdBy: user.id,
      }),
    );
    await this.users.manager.insert(UserRoleEntity, {
      id: uuidv4(),
      userId: id,
      roleId: role.id,
      isActive: true,
      assignedDate: new Date(),
      createdBy: user.id,
    } as any);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id, username, tempPassword },
    };
  }

  async portalUser(userId: string) {
    const u = await this.users.findOne({ where: { id: userId, isDeleted: false } });
    if (!u?.customerId) throw new NotFoundException(this.i18n.commonTranslate('user_not_found'));
    return u;
  }

  async resetPassword(user: UserDto, userId: string) {
    await this.assertDistributor((await this.portalUser(userId)).customerId!);
    return this.renewPassword(user, userId);
  }

  async toggleAccount(user: UserDto, userId: string) {
    await this.assertDistributor((await this.portalUser(userId)).customerId!);
    return this.flipAccount(user, userId);
  }

  private revokeSessions(by: UserDto, userId: string) {
    return this.users.manager.update(
      UserTokenEntity,
      { userId, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: by.id },
    );
  }

  @DefTransaction()
  async renewPassword(user: UserDto, userId: string) {
    const u = await this.portalUser(userId);
    const tempPassword = generateTempPassword();
    u.password = tempPassword;
    u.mustChangePassword = true;
    u.updatedBy = user.id;
    await this.users.save(u);
    await this.revokeSessions(user, userId);
    return {
      message: this.i18n.commonTranslate('change_password_success'),
      data: { username: u.username, tempPassword },
    };
  }

  @DefTransaction()
  async flipAccount(user: UserDto, userId: string) {
    const u = await this.portalUser(userId);
    await this.users.update(userId, { isActive: !u.isActive, updatedBy: user.id });
    if (u.isActive) await this.revokeSessions(user, userId);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Phạm vi ----------

  private mine(user: UserDto): string {
    if (!user.customerId) throw new ForbiddenException('Chỉ dành cho tài khoản nhà phân phối');
    return user.customerId;
  }

  /** Mình và mọi cấp dưới. */
  private async family(
    user: UserDto,
  ): Promise<{ id: string; code: string; name: string; level: number }[]> {
    return this.profiles.query(
      `WITH RECURSIVE t AS (
         SELECT p."customerId" AS id, 0 AS depth FROM distributor_profiles p WHERE p."customerId" = $1 AND p."isDeleted" = false
         UNION
         SELECT p."customerId", t.depth + 1 FROM distributor_profiles p JOIN t ON p."parentDistributorId" = t.id
          WHERE p."isDeleted" = false AND t.depth < 10)
       SELECT c.id, c.code, c.name, MIN(t.depth)::int AS level FROM t JOIN customers c ON c.id = t.id
        GROUP BY c.id, c.code, c.name ORDER BY level, c.name`,
      [this.mine(user)],
    );
  }

  private async inFamily(user: UserDto, distributorId?: string) {
    const id = distributorId || this.mine(user);
    if (!(await this.family(user)).some(f => f.id === id))
      throw new NotFoundException(this.i18n.commonTranslate('distributor_not_found'));
    return id;
  }

  // ---------- Thông tin chung ----------

  async me(user: UserDto) {
    const id = this.mine(user);
    const family = await this.family(user);
    if (!family.length) throw new ForbiddenException('Hồ sơ nhà phân phối không còn hiệu lực');
    const s = await this.credit.summary(id);
    const [due] = await this.profiles.query(
      `SELECT COALESCE(SUM(total - "paidAmount" - "creditedAmount"),0) AS total,
              COALESCE(SUM(total - "paidAmount" - "creditedAmount") FILTER (WHERE "dueDate" < $2),0) AS overdue
         FROM invoices WHERE "customerId" = $1 AND kind = 'invoice' AND status IN ('issued','partially_paid') AND "isDeleted" = false`,
      [id, vnDate()],
    );
    return {
      data: {
        distributor: family.find(f => f.id === id),
        children: family.filter(f => f.id !== id),
        creditLimit: s.credit ? Number(s.credit.creditLimit) : null,
        exposure: s.exposure,
        available: s.available,
        debt: Number(due.total),
        overdue: Number(due.overdue),
      },
    };
  }

  async outlets(user: UserDto) {
    return { data: await this.distributors.outletOptions(this.mine(user)) };
  }

  /** Hàng đang bán kèm giá mua của chính nhà phân phối này. */
  async catalog(user: UserDto) {
    const id = this.mine(user);
    const products = await this.profiles.manager.find(ProductEntity, {
      where: { isDeleted: false, isActive: true },
      select: { id: true, code: true, name: true, uomCode: true },
      order: { name: 'ASC' },
    });
    if (!products.length) return { data: [] };
    const prices = await this.prices.resolvePrices(
      id,
      products.map(p => p.id!),
      vnDate(),
    );
    const stock = new Map((await this.distributors.stockOf(id)).map(s => [s.productId, s.qty]));
    return {
      data: products
        .filter(p => prices[p.id!]?.listPrice > 0)
        .map(p => ({
          id: p.id,
          code: p.code,
          name: p.name,
          uomCode: prices[p.id!].uomCode || p.uomCode,
          price: prices[p.id!].listPrice,
          taxRate: prices[p.id!].taxRate,
          stock: stock.get(p.id!) ?? 0,
        })),
    };
  }

  // ---------- Tồn và đề xuất nhập ----------

  async stockReport(user: UserDto, q: { from: string; to: string; distributorId?: string }) {
    return this.distributors.stockReport(await this.inFamily(user, q.distributorId), q.from, q.to);
  }

  async replenishment(user: UserDto, targetDays = 30) {
    const id = this.mine(user);
    const target = Math.min(Math.max(targetDays, 1), 180);
    const to = vnDate();
    const from = vnDate(new Date(Date.now() - (VELOCITY_DAYS - 1) * 86_400_000));
    const { data } = await this.distributors.stockReport(id, from, to);
    const transit: { productId: string; qty: string }[] = await this.profiles.query(
      `SELECT l."productId", SUM(GREATEST(l.qty - l."deliveredQty", 0)) AS qty
         FROM sales_orders o JOIN sales_order_lines l ON l."salesOrderId" = o.id AND l."isDeleted" = false
        WHERE o."customerId" = $1 AND o."isDeleted" = false AND o.status IN ('draft','on_hold','confirmed','in_progress')
        GROUP BY 1`,
      [id],
    );
    const onWay = new Map(transit.map(t => [t.productId, Number(t.qty)]));
    const stock = new Map((await this.distributors.stockOf(id)).map(s => [s.productId, s.qty]));
    const rows = data.rows
      .map(r => ({
        productId: r.productId,
        code: r.code,
        product: r.product,
        stock: stock.get(r.productId) ?? 0,
        inTransit: onWay.get(r.productId) ?? 0,
        ...suggestReplenishment({
          netSellOut: r.sellOut - r.outletReturn,
          days: VELOCITY_DAYS,
          stock: stock.get(r.productId) ?? 0,
          inTransit: onWay.get(r.productId) ?? 0,
          targetDays: target,
        }),
      }))
      .filter(r => r.suggested > 0);
    return { data: { targetDays: target, velocityDays: VELOCITY_DAYS, rows } };
  }

  // ---------- Đơn bán ra ----------

  async sellOutPagination(user: UserDto, body: PaginationDto<DistributorOrderFilterDto>) {
    const ids = (await this.family(user)).map(f => f.id);
    if (!ids.length) return { data: [], total: 0 };
    const { status, outletId, distributorId } = body.where ?? {};
    return this.distributors.orderPagination({
      skip: body.skip,
      take: Math.min(body.take ?? 20, 100),
      where: { status, outletId, distributorId, distributorIds: ids } as DistributorOrderFilterDto,
    });
  }

  async sellOutDetail(user: UserDto, id: string) {
    const r = await this.distributors.orderDetail(id);
    await this.inFamily(user, r.data.distributorId);
    return r;
  }

  async createSellOut(user: UserDto, dto: PortalSellOutDto) {
    const id = this.mine(user);
    const options = await this.distributors.outletOptions(id);
    if (!options.some(o => o.value === dto.outletId)) this.err('portal_outlet_not_yours');
    return this.distributors.createOrder(user, { ...dto, distributorId: id });
  }

  /** Chỉ thao tác được trên đơn của chính mình, không phải của cấp dưới. */
  private async own(user: UserDto, orderId: string) {
    const { data } = await this.distributors.orderDetail(orderId);
    if (data.distributorId !== this.mine(user))
      throw new NotFoundException(this.i18n.commonTranslate('distributor_order_not_found'));
  }

  async sellOutAction(user: UserDto, id: string, action: 'confirm' | 'deliver' | 'cancel') {
    await this.own(user, id);
    if (action === 'confirm') return this.distributors.confirmOrder(user, id);
    if (action === 'deliver') return this.distributors.deliverOrder(user, id);
    return this.distributors.cancelOrder(user, id);
  }

  async sellOutReturn(user: UserDto, id: string, dto: DistributorReturnDto) {
    await this.own(user, id);
    return this.distributors.returnOrder(user, id, dto);
  }

  // ---------- Mua hàng của công ty ----------

  async purchases(user: UserDto, body: PaginationDto<object>) {
    const id = this.mine(user);
    const take = Math.min(body.take ?? 20, 100);
    const data = await this.profiles.query(
      `SELECT id, code, "orderDate", "expectedDeliveryDate", status, "deliveryStatus", "grandTotal", note
         FROM sales_orders WHERE "customerId" = $1 AND "isDeleted" = false ORDER BY "createdDate" DESC LIMIT $2 OFFSET $3`,
      [id, take, body.skip ?? 0],
    );
    const [{ n }] = await this.profiles.query(
      `SELECT COUNT(*)::int AS n FROM sales_orders WHERE "customerId" = $1 AND "isDeleted" = false`,
      [id],
    );
    return { data, total: n };
  }

  /** Tạo đơn nháp theo bảng giá; nhân viên phụ trách kiểm tra và xác nhận. Giá không nhận từ cổng. */
  @DefTransaction()
  async createPurchase(user: UserDto, dto: PortalPurchaseDto) {
    const customerId = this.mine(user);
    const r = await this.orders.create(
      { ...user, employeeId: undefined },
      {
        customerId,
        expectedDeliveryDate: dto.expectedDeliveryDate,
        shipToAddress: dto.shipToAddress,
        note: `[Đặt từ cổng nhà phân phối] ${dto.note ?? ''}`.trim(),
        lines: dto.lines.map(l => ({ productId: l.productId, qty: l.qty })),
      },
    );
    const [c] = await this.profiles.query(
      `SELECT name, "ownerEmployeeId" FROM customers WHERE id = $1`,
      [customerId],
    );
    await this.notices.toEmployees([c.ownerEmployeeId], {
      kind: 'order',
      title: `Đơn đặt hàng mới từ ${c.name}`,
      body: `Đơn ${r.data.code} đang chờ kiểm tra và xác nhận`,
      refType: 'sales_order',
      refId: r.data.id,
    });
    return r;
  }

  async invoices(user: UserDto, body: PaginationDto<object>) {
    const id = this.mine(user);
    const take = Math.min(body.take ?? 20, 100);
    const cond = `"customerId" = $1 AND "isDeleted" = false AND status IN ('issued','partially_paid','paid')`;
    const data = await this.profiles.query(
      `SELECT id, "invoiceNo", "invoiceSymbol", "invoiceDate", "dueDate", kind, status, total, "paidAmount",
              total - "paidAmount" - "creditedAmount" AS outstanding
         FROM invoices WHERE ${cond} ORDER BY "invoiceDate" DESC LIMIT $2 OFFSET $3`,
      [id, take, body.skip ?? 0],
    );
    const [{ n }] = await this.profiles.query(
      `SELECT COUNT(*)::int AS n FROM invoices WHERE ${cond}`,
      [id],
    );
    return { data, total: n };
  }
}
