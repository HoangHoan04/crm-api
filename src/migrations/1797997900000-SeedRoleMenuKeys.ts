import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gán khóa menu (permissionKeys) cho các vai trò mẫu. Thiếu khóa này thì
 * người dùng không phải admin thấy thanh menu trống dù API vẫn cho phép.
 * Khóa trùng với `key` của các mục lá trong ROUTES ở crm-admin.
 */
const SALES = [
  'HOME',
  'LEAD',
  'OPPORTUNITY',
  'QUOTATION',
  'SALES_ORDER',
  'FORECAST',
  'CUSTOMER',
  'TICKET',
  'PRODUCT',
  'PRICE_LIST',
];
const MENU: Record<string, string[]> = {
  NHAN_VIEN_KD: SALES,
  TRUONG_NHOM: SALES,
  GD_KINH_DOANH: [...SALES, 'PAYMENT_TERM', 'APPROVAL_RULES'],
  GIAM_DOC: [...SALES, 'PAYMENT_TERM', 'APPROVAL_RULES', 'SLA_POLICY', 'CALENDAR'],
  KE_TOAN_CONG_NO: ['HOME', 'CUSTOMER', 'SALES_ORDER', 'QUOTATION', 'PAYMENT_TERM'],
  CSKH: ['HOME', 'TICKET', 'CUSTOMER', 'SALES_ORDER', 'PRODUCT'],
};

export class SeedRoleMenuKeys1797997900000 implements MigrationInterface {
  name = 'SeedRoleMenuKeys1797997900000';

  public async up(q: QueryRunner): Promise<void> {
    for (const [code, keys] of Object.entries(MENU)) {
      await q.query(
        `UPDATE "roles" SET "permissionKeys" = $2::text WHERE "code" = $1::varchar AND ("permissionKeys" IS NULL OR "permissionKeys" = '')`,
        [code, keys.join(',')],
      );
    }
    // Giám đốc được cấu hình lịch làm việc và SLA.
    await q.query(
      `UPDATE "roles" SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/business-calendars,/api/admin/sla-policies'
       WHERE "code" = 'GIAM_DOC' AND "apiAllowPaths" NOT LIKE '%/api/admin/business-calendars%'`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE "roles" SET "permissionKeys" = NULL WHERE "code" = ANY($1)`, [
      Object.keys(MENU),
    ]);
  }
}
