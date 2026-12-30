import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { isUuid } from '~/common/helpers/validate.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { CoreDecisionEntity } from '~/entities';
import { CustomerMergeService } from '~/modules/customer/merge.service';
import { SalesReturnService } from '~/modules/finance/services/sales-return.service';
import { CampaignService } from '~/modules/privacy/services/campaign.service';
import { QuotationService } from '~/modules/sales/services/quotation.service';
import { SalesOrderService } from '~/modules/sales/services/sales-order.service';
import { UserRepo } from '~/repositories';
import { DecideDto } from '../dto';
import { CoreAccessService } from './core-access.service';

const vnd = (v: unknown) => `${Number(v ?? 0).toLocaleString('vi-VN')} đ`;
const day = (v: any) =>
  v ? new Date(v).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '';
const HOLD: Record<string, string> = {
  credit_limit: 'Vượt hạn mức nợ',
  overdue: 'Nợ quá hạn',
  price_floor: 'Giá dưới sàn',
};

interface Kind {
  key: string;
  type: string;
  typeName: string;
  path: string;
  /** Vai trò được duyệt; trống là theo điều kiện trong câu truy vấn. */
  roles?: string[];
  /** Cột lập phiếu: người lập không tự duyệt. $1 là id tài khoản, $2 là vai trò, $3 là quản trị. */
  pending: string;
  /** Việc chính người này đã quyết. $1 là id tài khoản. */
  done: string;
  map: (r: any) => object;
  url: (r: any) => string;
  canReject: boolean;
}

const REQ = `LEFT JOIN users u ON u.id = x."createdBy" LEFT JOIN employees re ON re.id = u."employeeId"`;
const REQ_NAME = `COALESCE(re."fullName", u.username, '') AS "requesterName"`;

const KINDS: Kind[] = [
  {
    key: 'quotation',
    type: 'QUOTATION',
    typeName: 'Báo giá',
    path: '/api/admin/quotations',
    canReject: true,
    pending: `SELECT x.*, c.name AS customer, ${REQ_NAME},
        (SELECT MAX(a."actedAt") FROM approval_logs a WHERE a."docId" = x.id AND a.action = 'submit') AS at
      FROM quotations x JOIN customers c ON c.id = x."customerId" ${REQ}
      WHERE x."isDeleted" = false AND x.status = 'pending' AND ($3 OR (x."createdBy" <> $1
        AND x."ownerEmployeeId" IS DISTINCT FROM (SELECT "employeeId" FROM users WHERE id = $1)
        AND EXISTS (SELECT 1 FROM discount_approval_rules r WHERE r."isDeleted" = false
          AND r.level >= x."requiredApprovalLevel" AND r."approverRoleCode" = ANY($2::text[]))))`,
    done: `SELECT DISTINCT ON (x.id) x.*, c.name AS customer, ${REQ_NAME}, a."actedAt" AS at,
        CASE a.action WHEN 'approve' THEN 'APPROVED' ELSE 'REJECTED' END AS decision
      FROM approval_logs a JOIN quotations x ON x.id = a."docId" JOIN customers c ON c.id = x."customerId" ${REQ}
      WHERE a."docType" = 'quotation' AND a."actorId" = $1 AND a.action IN ('approve','reject') ORDER BY x.id, a."actedAt" DESC`,
    url: r => `/sales/quotations/detail/${r.id}`,
    map: r => ({
      code: r.code,
      title: `Báo giá ${r.code} cho ${r.customer}`,
      summary: r.belowFloor ? 'Có dòng bán dưới giá sàn' : (r.note ?? ''),
      amount: Number(r.grandTotal),
      fields: [
        { label: 'Khách hàng', value: r.customer },
        { label: 'Tổng tiền', value: vnd(r.grandTotal) },
        { label: 'Giảm giá', value: `${Number(r.totalDiscountPercent)}%` },
        { label: 'Hiệu lực đến', value: day(r.validUntil) },
      ],
    }),
  },
  {
    key: 'order',
    type: 'ORDER_HOLD',
    typeName: 'Đơn tạm giữ',
    path: '/api/admin/sales-orders',
    roles: ['KE_TOAN_CONG_NO', 'GIAM_DOC'],
    // Không mở giữ thì đơn vẫn giữ; hủy đơn là việc khác, làm trong CRM.
    canReject: false,
    pending: `SELECT x.*, c.name AS customer, ${REQ_NAME}, x."updatedDate" AS at
      FROM sales_orders x JOIN customers c ON c.id = x."customerId" ${REQ}
      WHERE x."isDeleted" = false AND x.status = 'on_hold' AND ($3 OR $2::text[] IS NOT NULL) AND $1::uuid IS NOT NULL`,
    done: `SELECT x.*, c.name AS customer, ${REQ_NAME}, a."actedAt" AS at, 'APPROVED' AS decision
      FROM approval_logs a JOIN sales_orders x ON x.id = a."docId" JOIN customers c ON c.id = x."customerId" ${REQ}
      WHERE a."docType" = 'sales_order' AND a."actorId" = $1 AND a.action = 'release'`,
    url: r => `/sales/orders/detail/${r.id}`,
    map: r => ({
      code: r.code,
      title: `Mở giữ đơn ${r.code} của ${r.customer}`,
      summary: r.holdNote ?? HOLD[r.holdReason] ?? '',
      amount: Number(r.grandTotal),
      fields: [
        { label: 'Khách hàng', value: r.customer },
        { label: 'Tổng tiền', value: vnd(r.grandTotal) },
        ...(r.holdReason
          ? [{ label: 'Lý do giữ', value: HOLD[r.holdReason] ?? r.holdReason }]
          : []),
      ],
    }),
  },
  {
    key: 'return',
    type: 'SALES_RETURN',
    typeName: 'Trả hàng',
    path: '/api/admin/sales-returns',
    roles: ['TRUONG_NHOM', 'GD_KINH_DOANH', 'GIAM_DOC', 'KE_TOAN_CONG_NO'],
    canReject: true,
    pending: `SELECT x.*, c.name AS customer, o.code AS "orderCode", ${REQ_NAME}, x."createdDate" AS at
      FROM sales_returns x JOIN customers c ON c.id = x."customerId" JOIN sales_orders o ON o.id = x."salesOrderId" ${REQ}
      WHERE x."isDeleted" = false AND x.status = 'draft' AND x."createdBy" <> $1 AND ($3 OR $2::text[] IS NOT NULL)`,
    done: `SELECT x.*, c.name AS customer, o.code AS "orderCode", ${REQ_NAME}, l.at, 'APPROVED' AS decision
      FROM (SELECT "entityId", MAX("createdDate") AS at FROM action_logs
             WHERE "createdBy" = $1 AND "entityType" = 'SalesReturnEntity' AND description LIKE 'Duyệt trả hàng%' GROUP BY 1) l
      JOIN sales_returns x ON x.id::text = l."entityId"::text JOIN customers c ON c.id = x."customerId" JOIN sales_orders o ON o.id = x."salesOrderId" ${REQ}`,
    url: () => '/finance/sales-returns',
    map: r => ({
      code: r.code,
      title: `${r.customer} trả hàng đơn ${r.orderCode}`,
      summary: r.reason,
      amount: Number(r.total),
      fields: [
        { label: 'Khách hàng', value: r.customer },
        { label: 'Đơn gốc', value: r.orderCode },
        { label: 'Tiền giảm', value: vnd(r.total) },
      ],
    }),
  },
  {
    key: 'merge',
    type: 'CUSTOMER_MERGE',
    typeName: 'Gộp hồ sơ khách',
    path: '/api/admin/customer-merges',
    roles: ['TRUONG_NHOM', 'GD_KINH_DOANH', 'GIAM_DOC'],
    canReject: true,
    pending: `SELECT x.*, t.code || ' ' || t.name AS target, s.code || ' ' || s.name AS source, ${REQ_NAME}, x."createdDate" AS at
      FROM customer_merge_requests x JOIN customers t ON t.id = x."targetCustomerId" JOIN customers s ON s.id = x."sourceCustomerId" ${REQ}
      WHERE x."isDeleted" = false AND x.status = 'pending' AND x."createdBy" <> $1 AND ($3 OR $2::text[] IS NOT NULL)`,
    done: `SELECT x.*, t.code || ' ' || t.name AS target, s.code || ' ' || s.name AS source, ${REQ_NAME}, x."decidedAt" AS at,
        CASE x.status WHEN 'rejected' THEN 'REJECTED' ELSE 'APPROVED' END AS decision
      FROM customer_merge_requests x JOIN customers t ON t.id = x."targetCustomerId" JOIN customers s ON s.id = x."sourceCustomerId" ${REQ}
      WHERE x."isDeleted" = false AND x.status <> 'pending' AND x."updatedBy" = $1`,
    url: () => '/customers/merges',
    map: r => ({
      code: r.target.split(' ')[0],
      title: `Gộp ${r.source} vào ${r.target}`,
      summary: r.reason,
      amount: null,
      fields: [
        { label: 'Hồ sơ giữ lại', value: r.target },
        { label: 'Hồ sơ gộp vào', value: r.source },
      ],
    }),
  },
  {
    key: 'campaign',
    type: 'CAMPAIGN',
    typeName: 'Ngân sách chiến dịch',
    path: '/api/admin/campaigns',
    roles: ['GIAM_DOC', 'GD_KINH_DOANH'],
    canReject: false,
    pending: `SELECT x.*, ${REQ_NAME}, x."createdDate" AS at FROM campaigns x ${REQ}
      WHERE x."isDeleted" = false AND x.status IN ('draft','running') AND x."approvedAt" IS NULL AND x.budget > 0
        AND x."createdBy" <> $1 AND ($3 OR $2::text[] IS NOT NULL)`,
    done: `SELECT x.*, ${REQ_NAME}, x."approvedAt" AS at, 'APPROVED' AS decision FROM campaigns x ${REQ}
      WHERE x."isDeleted" = false AND x."approvedAt" IS NOT NULL
        AND x."approvedByName" = (SELECT COALESCE(e."fullName", u2.username) FROM users u2 LEFT JOIN employees e ON e.id = u2."employeeId" WHERE u2.id = $1)`,
    url: r => `/privacy/campaigns/detail/${r.id}`,
    map: r => ({
      code: r.code,
      title: `Duyệt ngân sách chiến dịch ${r.name}`,
      summary: r.objective ?? '',
      amount: Number(r.budget),
      fields: [
        { label: 'Ngân sách', value: vnd(r.budget) },
        { label: 'Kênh', value: r.channel },
        { label: 'Bắt đầu', value: day(r.startDate) },
      ],
    }),
  },
];

/** Hộp duyệt chung: đưa việc chờ duyệt của CRM sang Core và chạy đúng nghiệp vụ duyệt sẵn có. */
@Injectable()
export class CoreApprovalService {
  constructor(
    private readonly users: UserRepo,
    private readonly access: CoreAccessService,
    private readonly quotations: QuotationService,
    private readonly orders: SalesOrderService,
    private readonly returns: SalesReturnService,
    private readonly merges: CustomerMergeService,
    private readonly campaigns: CampaignService,
  ) {}

  private get em() {
    return this.users.manager;
  }

  async list(user: UserDto, view = 'PENDING', page = 1, pageSize = 50) {
    const done = view === 'DONE';
    const can = await this.access.checker(user);
    const roles = [...(await getRoleCodes(this.em, user.id))];
    const kinds = KINDS.filter(
      k =>
        can(k.path) && (done || user.isAdmin || !k.roles || k.roles.some(r => roles.includes(r))),
    );
    const lists = await Promise.all(
      kinds.map(async k => {
        const rows: any[] = await this.em.query(
          `SELECT * FROM (${done ? k.done : k.pending}) z ORDER BY z.at DESC NULLS LAST LIMIT 500`,
          done ? [user.id] : [user.id, roles, !!user.isAdmin],
        );
        return rows.map(r => ({
          id: `${k.key}:${r.id}`,
          type: k.type,
          typeName: k.typeName,
          ...k.map(r),
          requesterName: r.requesterName,
          submittedAt: r.at ?? r.createdDate,
          dueAt: null,
          status: done ? r.decision : 'PENDING',
          url: k.url(r),
          canApprove: !done,
          canReject: !done && k.canReject,
        }));
      }),
    );
    const all = lists
      .flat()
      .sort((a, b) => +new Date(b.submittedAt as any) - +new Date(a.submittedAt as any));
    const size = Math.min(Math.max(1, Number(pageSize) || 50), 200);
    const skip = (Math.max(1, Number(page) || 1) - 1) * size;
    return { total: all.length, items: all.slice(skip, skip + size) };
  }

  @DefTransaction()
  async decide(user: UserDto, ref: string, dto: DecideDto) {
    const [key, id] = ref.split(':');
    const kind = KINDS.find(k => k.key === key);
    if (!kind || !isUuid(id)) throw new NotFoundException('Không có việc này');
    if (!(await this.access.checker(user))(kind.path))
      throw new ForbiddenException('Bạn không có quyền với việc này');
    const reject = dto.action === 'REJECT';
    const comment = dto.comment?.trim() || '';
    if (reject && !kind.canReject)
      throw new BusinessException(
        `${kind.typeName} không có bước từ chối, vui lòng xử lý trong CRM`,
      );
    if (reject && !comment) throw new BusinessException('Từ chối phải ghi lý do');
    const result = { id: ref, status: reject ? 'REJECTED' : 'APPROVED' };
    if (dto.idempotencyKey) {
      const inserted = await this.em
        .createQueryBuilder()
        .insert()
        .into(CoreDecisionEntity)
        .values({ id: dto.idempotencyKey, userId: user.id, target: ref, action: dto.action })
        .orIgnore()
        .returning('id')
        .execute();
      if (!inserted.raw.length) {
        const old = await this.em.findOne(CoreDecisionEntity, {
          where: { id: dto.idempotencyKey },
        });
        // Core gửi lại vì chưa nhận được trả lời: việc đã xong thì trả đúng kết quả cũ.
        if (old?.userId === user.id && old.target === ref && old.action === dto.action)
          return result;
        throw new ConflictException('Khóa chống lặp đã dùng cho việc khác');
      }
    }
    await this.assertPending(kind, id);
    if (key === 'quotation')
      await (reject
        ? this.quotations.returnToDraft(user, id, comment)
        : this.quotations.approve(user, id, comment || undefined));
    else if (key === 'order') await this.orders.releaseHold(user, id, comment || 'Duyệt từ Core');
    else if (key === 'return')
      await (reject ? this.returns.reject(user, id, comment) : this.returns.approve(user, id));
    else if (key === 'merge')
      await this.merges.decide(user, id, { approve: !reject, note: comment || undefined } as any);
    else await this.campaigns.approve(user, id);
    return result;
  }

  /** Khóa dòng để hai người bấm cùng lúc thì người sau biết đã có người xử lý. */
  private async assertPending(kind: Kind, id: string) {
    const table: Record<string, [string, string]> = {
      quotation: ['quotations', `status = 'pending'`],
      order: ['sales_orders', `status = 'on_hold'`],
      return: ['sales_returns', `status = 'draft'`],
      merge: ['customer_merge_requests', `status = 'pending'`],
      campaign: ['campaigns', `"approvedAt" IS NULL AND status IN ('draft','running')`],
    };
    const [name, open] = table[kind.key];
    const [r] = await this.em.query(
      `SELECT (${open}) AS open FROM ${name} WHERE id = $1 AND "isDeleted" = false FOR UPDATE`,
      [id],
    );
    if (!r) throw new NotFoundException('Không có việc này');
    if (!r.open)
      throw new ConflictException({
        code: 'ALREADY_DECIDED',
        message: 'Việc này đã có người xử lý',
      });
  }
}
