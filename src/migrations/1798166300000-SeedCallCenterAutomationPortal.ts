import { MigrationInterface, QueryRunner } from 'typeorm';

const SYSTEM = '00000000-0000-0000-0000-000000000000';
const A = (...p: string[]) => p.map(x => `/api/admin/${x}`);
const CALLS = A('calls', 'call-lists');
const ALL = A(
  'lead-rules',
  'web-forms',
  'customer-merges',
  'warranties',
  'warranty-claims',
  'calls',
  'call-lists',
  'call-settings',
  'automations',
  'ab-tests',
  'attribution',
  'distributors',
  'distributor-orders',
  'distributor-bonuses',
  'distributor-accounts',
);
const ALL_MENU =
  'LEAD_SETTING,OPPORTUNITY_POOL,CUSTOMER_MERGE,WARRANTY,CALL_DESK,CALL_LOG,CALL_LIST,CALL_REPORT,CALL_SETTING,AUTOMATION,AB_TEST,ATTRIBUTION,DISTRIBUTOR,DISTRIBUTOR_BONUS';

/** Quyền API và menu cho tổng đài, tiếp thị tự động, bảo hành, gộp hồ sơ, cổng nhà phân phối. */
const GRANTS: Record<string, { paths: string[]; menu: string }> = {
  GIAM_DOC: { paths: ALL, menu: ALL_MENU },
  GD_KINH_DOANH: { paths: ALL, menu: ALL_MENU },
  TRUONG_NHOM: {
    paths: [...CALLS, ...A('lead-rules', 'customer-merges', 'warranties')],
    menu: 'LEAD_SETTING,OPPORTUNITY_POOL,CUSTOMER_MERGE,CALL_DESK,CALL_LOG,CALL_LIST,CALL_REPORT',
  },
  NHAN_VIEN_KD: {
    paths: [...CALLS, ...A('customer-merges', 'warranties')],
    menu: 'OPPORTUNITY_POOL,CUSTOMER_MERGE,CALL_DESK,CALL_LOG,CALL_LIST',
  },
  CSKH: {
    paths: [
      ...CALLS,
      ...A('customer-merges', 'warranties', 'warranty-claims', 'leads', 'lead-sources'),
    ],
    menu: 'LEAD,CUSTOMER_MERGE,WARRANTY,CALL_DESK,CALL_LOG,CALL_LIST,CALL_REPORT',
  },
  MARKETING: {
    paths: A(
      'automations',
      'ab-tests',
      'attribution',
      'web-forms',
      'lead-rules',
      'lead-sources',
      'call-lists',
    ),
    menu: 'LEAD_SETTING,CALL_LIST,AUTOMATION,AB_TEST,ATTRIBUTION',
  },
  QUAN_LY_KENH: {
    paths: A('distributor-bonuses', 'distributor-accounts'),
    menu: 'DISTRIBUTOR_BONUS',
  },
  BAO_VE_DU_LIEU: { paths: A('calls'), menu: 'CALL_LOG' },
};

const SCORING: [signal: string, name: string, points: number][] = [
  ['target_industry', 'Đúng ngành mục tiêu', 20],
  ['decision_maker', 'Người liên hệ có quyền quyết định', 20],
  ['quote_requested', 'Đã yêu cầu báo giá', 30],
  ['timeline_3m', 'Dự định mua trong 3 tháng', 20],
  ['no_response_3', 'Không phản hồi sau 3 lần liên hệ', -20],
  ['bad_contact', 'Số điện thoại hoặc email sai', -50],
];

export class SeedCallCenterAutomationPortal1798166300000 implements MigrationInterface {
  name = 'SeedCallCenterAutomationPortal1798166300000';

  public async up(q: QueryRunner): Promise<void> {
    for (const [code, g] of Object.entries(GRANTS)) {
      const [r] = await q.query(
        `SELECT id, "apiAllowPaths", "permissionKeys" FROM roles WHERE code = $1 AND "isDeleted" = false`,
        [code],
      );
      if (!r) continue;
      const merge = (cur: string | null, add: string[]) =>
        [...new Set([...(cur ?? '').split(','), ...add].map(x => x.trim()).filter(Boolean))].join(
          ',',
        );
      await q.query(`UPDATE roles SET "apiAllowPaths" = $2, "permissionKeys" = $3 WHERE id = $1`, [
        r.id,
        merge(r.apiAllowPaths, g.paths),
        merge(r.permissionKeys, g.menu.split(',')),
      ]);
    }
    await q.query(
      `INSERT INTO roles ("createdBy", code, name, description, "apiAllowPaths", "permissionKeys")
       SELECT $1::uuid, 'NPP_PORTAL', 'Cổng nhà phân phối', 'Tài khoản của nhà phân phối: chỉ thấy dữ liệu của mình và cấp dưới', '/api/admin/portal', 'PORTAL'
        WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = 'NPP_PORTAL')`,
      [SYSTEM],
    );
    for (const [signal, name, points] of SCORING)
      await q.query(
        `INSERT INTO lead_scoring_rules ("createdBy", signal, name, points)
         SELECT $1::uuid, $2::varchar, $3::varchar, $4::int
          WHERE NOT EXISTS (SELECT 1 FROM lead_scoring_rules WHERE signal = $2::varchar AND "isDeleted" = false)`,
        [SYSTEM, signal, name, points],
      );
    await q.query(
      `INSERT INTO call_center_settings ("createdBy", "recordingNotice")
       SELECT $1::uuid, 'Cuộc gọi này được ghi âm để nâng cao chất lượng phục vụ.'
        WHERE NOT EXISTS (SELECT 1 FROM call_center_settings WHERE "isDeleted" = false)`,
      [SYSTEM],
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const [code, g] of Object.entries(GRANTS)) {
      const [r] = await q.query(
        `SELECT id, "apiAllowPaths", "permissionKeys" FROM roles WHERE code = $1`,
        [code],
      );
      if (!r) continue;
      const drop = (cur: string | null, del: string[]) =>
        (cur ?? '')
          .split(',')
          .filter(x => x && !del.includes(x))
          .join(',');
      // Quyền đã có từ trước mà trùng với phần thêm thì giữ lại.
      const keep = ['/api/admin/distributor-orders', '/api/admin/distributors', 'DISTRIBUTOR'];
      await q.query(`UPDATE roles SET "apiAllowPaths" = $2, "permissionKeys" = $3 WHERE id = $1`, [
        r.id,
        drop(
          r.apiAllowPaths,
          g.paths.filter(p => !keep.includes(p)),
        ),
        drop(
          r.permissionKeys,
          g.menu.split(',').filter(m => !keep.includes(m)),
        ),
      ]);
    }
    await q.query(`DELETE FROM call_center_settings WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM lead_scoring_rules WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(
      `DELETE FROM roles WHERE code = 'NPP_PORTAL' AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur."roleId" = roles.id)`,
    );
  }
}
