import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dữ liệu mặc định cho CRM-05:
 * - Vai trò nghiệp vụ dùng để duyệt chiết khấu, duyệt bảng giá, đặt hạn mức và mở tạm giữ.
 * - Ma trận duyệt chiết khấu theo tài liệu nghiệp vụ: ≤5% nhân viên, ≤10% trưởng nhóm,
 *   ≤15% giám đốc kinh doanh, trên 15% hoặc dưới giá sàn: giám đốc.
 * - Một số điều khoản thanh toán thông dụng.
 */
const SYSTEM = '00000000-0000-0000-0000-000000000000';

const ROLES: [string, string, string][] = [
  [
    'NHAN_VIEN_KD',
    'Nhân viên kinh doanh',
    'Làm việc với tiềm năng, khách hàng, cơ hội, báo giá, đơn hàng của mình',
  ],
  ['TRUONG_NHOM', 'Trưởng nhóm kinh doanh', 'Duyệt báo giá chiết khấu đến 10%'],
  ['GD_KINH_DOANH', 'Giám đốc kinh doanh', 'Duyệt báo giá chiết khấu đến 15%, duyệt bảng giá'],
  [
    'GIAM_DOC',
    'Giám đốc',
    'Duyệt mọi mức chiết khấu và giá dưới giá sàn, duyệt bảng giá, hạn mức nợ',
  ],
  ['KE_TOAN_CONG_NO', 'Kế toán công nợ', 'Đặt hạn mức nợ, mở tạm giữ đơn hàng'],
];

/** Đường dẫn API các vai trò nghiệp vụ được gọi (PermissionGuard). Quản trị hệ thống không cần. */
const CRM_API_PATHS = [
  '/api/admin/leads',
  '/api/admin/opportunities',
  '/api/admin/customers',
  '/api/admin/quotations',
  '/api/admin/sales-orders',
  '/api/admin/price-lists',
  '/api/admin/customer-credits',
  '/api/admin/products',
  '/api/admin/payment-terms',
  '/api/admin/discount-approval-rules',
  '/api/admin/lead-sources',
  '/api/admin/sales-stages',
  '/api/admin/reason-codes',
  '/api/admin/customer-groups',
  '/api/admin/territories',
  '/api/admin/employees/select-box',
  '/api/admin/action-log',
].join(',');

const RULES: [number, string, number, string | null][] = [
  [0, 'Nhân viên tự quyết', 5, null],
  [1, 'Trưởng nhóm', 10, 'TRUONG_NHOM'],
  [2, 'Giám đốc kinh doanh', 15, 'GD_KINH_DOANH'],
  [3, 'Giám đốc', 100, 'GIAM_DOC'],
];

const TERMS: [string, string, number, number, string][] = [
  ['COD', 'Thanh toán khi nhận hàng', 0, 0, 'delivery_date'],
  ['TT30', 'Thanh toán trong 30 ngày kể từ ngày hóa đơn', 0, 30, 'invoice_date'],
  ['COC30', 'Đặt cọc 30%, còn lại trong 15 ngày sau giao hàng', 30, 15, 'delivery_date'],
  ['TRUOC100', 'Thanh toán 100% trước khi giao', 100, 0, 'order_date'],
];

export class SeedSalesMasterData1797994900000 implements MigrationInterface {
  name = 'SeedSalesMasterData1797994900000';

  public async up(q: QueryRunner): Promise<void> {
    for (const [code, name, description] of ROLES) {
      await q.query(
        `INSERT INTO "roles" ("createdBy","code","name","description","apiAllowPaths")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::text,$5::text
         WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "code" = $2)`,
        [SYSTEM, code, name, description, CRM_API_PATHS],
      );
    }
    for (const [level, name, max, role] of RULES) {
      await q.query(
        `INSERT INTO "discount_approval_rules" ("createdBy","level","name","maxDiscountPercent","approverRoleCode")
         SELECT $1::uuid,$2::int,$3::varchar,$4::numeric,$5::varchar
         WHERE NOT EXISTS (SELECT 1 FROM "discount_approval_rules" WHERE "level" = $2 AND "isDeleted" = false)`,
        [SYSTEM, level, name, max, role],
      );
    }
    for (const [code, name, deposit, days, basis] of TERMS) {
      await q.query(
        `INSERT INTO "payment_terms" ("createdBy","code","name","depositPercent","creditDays","dueBasis")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::numeric,$5::int,$6::varchar
         WHERE NOT EXISTS (SELECT 1 FROM "payment_terms" WHERE "code" = $2 AND "isDeleted" = false)`,
        [SYSTEM, code, name, deposit, days, basis],
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "payment_terms" WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM "discount_approval_rules" WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM "roles" WHERE "createdBy" = $1 AND "code" = ANY($2)`, [
      SYSTEM,
      ROLES.map(r => r[0]),
    ]);
  }
}
