import { MigrationInterface, QueryRunner } from 'typeorm';

const SYSTEM = '00000000-0000-0000-0000-000000000000';
const A = (...p: string[]) => p.map(x => `/api/admin/${x}`).join(',');

/** Quyền API (khớp tiền tố) và khóa menu cho CRM-09..13 theo vai trò; dữ liệu mẫu chính sách hoa hồng và tích điểm. */
const GRANTS: Record<string, { paths: string; menu: string }> = {
  NHAN_VIEN_KD: {
    paths: A(
      'contracts',
      'invoices',
      'payments/open-invoices',
      'sales-returns',
      'activities',
      'routes',
      'visits',
      'files',
      'loyalty/balance',
      'rfm/customers',
      'rfm/customer',
      'sales-targets/progress',
      'commissions/period',
      'commissions/confirm',
      'commissions/dispute',
      'commissions/splits',
      'reports',
    ),
    menu: 'CONTRACT,INVOICE,SALES_RETURN,AGING,ACTIVITY,VISIT,RFM,SALES_TARGET,COMMISSION,REPORT',
  },
  TRUONG_NHOM: {
    paths: A(
      'contracts',
      'invoices',
      'payments/open-invoices',
      'sales-returns',
      'activities',
      'routes',
      'visits',
      'files',
      'loyalty',
      'rfm',
      'sales-teams',
      'sales-targets',
      'commissions',
      'reports',
    ),
    menu: 'CONTRACT,INVOICE,SALES_RETURN,AGING,ACTIVITY,ROUTE,VISIT,RFM,SALES_TARGET,COMMISSION,REPORT',
  },
  GD_KINH_DOANH: {
    paths: A(
      'contracts',
      'invoices',
      'payments',
      'sales-returns',
      'activities',
      'routes',
      'visits',
      'files',
      'loyalty',
      'rfm',
      'sales-teams',
      'sales-targets',
      'commissions',
      'reports',
      'exports',
    ),
    menu: 'CONTRACT,INVOICE,PAYMENT,SALES_RETURN,AGING,ACTIVITY,ROUTE,VISIT,RFM,LOYALTY,SALES_TEAM,SALES_TARGET,COMMISSION,REPORT,EXPORT',
  },
  GIAM_DOC: {
    paths: A(
      'contracts',
      'invoices',
      'payments',
      'sales-returns',
      'activities',
      'routes',
      'visits',
      'files',
      'loyalty',
      'rfm',
      'sales-teams',
      'sales-targets',
      'commissions',
      'reports',
      'exports',
    ),
    menu: 'CONTRACT,INVOICE,PAYMENT,SALES_RETURN,AGING,ACTIVITY,ROUTE,VISIT,RFM,LOYALTY,SALES_TEAM,SALES_TARGET,COMMISSION,REPORT,EXPORT',
  },
  KE_TOAN_CONG_NO: {
    paths: A(
      'contracts',
      'invoices',
      'payments',
      'sales-returns',
      'activities',
      'commissions',
      'reports',
      'customer-credits',
    ),
    menu: 'CONTRACT,INVOICE,PAYMENT,SALES_RETURN,AGING,ACTIVITY,COMMISSION,REPORT',
  },
  CSKH: {
    paths: A('activities', 'loyalty', 'rfm/customer', 'invoices', 'sales-returns'),
    menu: 'ACTIVITY,LOYALTY,INVOICE,SALES_RETURN',
  },
  MARKETING: {
    paths: A('reports/campaigns', 'reports/funnel', 'exports', 'rfm', 'loyalty', 'activities'),
    menu: 'RFM,LOYALTY,REPORT,EXPORT,ACTIVITY',
  },
  THU_NGAN: { paths: A('loyalty/balance'), menu: '' },
  QUAN_LY_CUA_HANG: { paths: A('loyalty', 'reports/overview'), menu: 'LOYALTY' },
  QUAN_LY_KENH: {
    paths: A('routes', 'visits', 'files', 'activities'),
    menu: 'ROUTE,VISIT,ACTIVITY',
  },
};

export class SeedFinancePerformanceEngagement1798012700000 implements MigrationInterface {
  name = 'SeedFinancePerformanceEngagement1798012700000';

  public async up(q: QueryRunner): Promise<void> {
    for (const [code, g] of Object.entries(GRANTS)) {
      await q.query(
        `UPDATE roles SET "apiAllowPaths" = COALESCE(NULLIF("apiAllowPaths", ''), '') || ',' || $2::text,
                          "permissionKeys" = CASE WHEN $3::text = '' THEN "permissionKeys" ELSE COALESCE(NULLIF("permissionKeys", ''), 'HOME') || ',' || $3::text END
          WHERE code = $1::varchar AND COALESCE("apiAllowPaths", '') NOT LIKE '%/api/admin/activities%' AND COALESCE("apiAllowPaths", '') NOT LIKE '%/api/admin/loyalty/balance%'`,
        [code, g.paths, g.menu],
      );
    }
    await q.query(
      `INSERT INTO commission_policies ("createdBy", name, "ratePercent", "effectiveFrom", note)
       SELECT $1::uuid, 'Hoa hồng chuẩn 3% tiền thu trước thuế', 3, '2026-01-01', 'Mẫu theo tài liệu nghiệp vụ; sửa trước khi dùng thật'
       WHERE NOT EXISTS (SELECT 1 FROM commission_policies WHERE "isDeleted" = false)`,
      [SYSTEM],
    );
    await q.query(
      `INSERT INTO loyalty_programs ("createdBy", code, name, "amountPerPoint", "pointValue", "expiryMonths", "effectiveFrom")
       SELECT $1::uuid, 'TICHDIEM', 'Tích điểm khách hàng', 100000, 1000, 12, '2026-01-01'
       WHERE NOT EXISTS (SELECT 1 FROM loyalty_programs WHERE "isDeleted" = false)`,
      [SYSTEM],
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM loyalty_programs WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM commission_policies WHERE "createdBy" = $1`, [SYSTEM]);
  }
}
