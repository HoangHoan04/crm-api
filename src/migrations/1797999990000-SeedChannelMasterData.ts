import { MigrationInterface, QueryRunner } from 'typeorm';

const SYSTEM = '00000000-0000-0000-0000-000000000000';
const COMMON =
  '/api/admin/products/select-box,/api/admin/customers,/api/admin/employees/select-box,/api/admin/action-log';

/** CRM-08: vai trò kênh bán, quyền API và menu. */
export class SeedChannelMasterData1797999990000 implements MigrationInterface {
  name = 'SeedChannelMasterData1797999990000';

  public async up(q: QueryRunner): Promise<void> {
    const roles: [string, string, string, string, string][] = [
      [
        'THU_NGAN',
        'Thu ngân',
        'Bán tại quầy, mở/đóng ca',
        `/api/admin/pos-shifts,/api/admin/pos-sales,/api/admin/pos-profiles/select-box,${COMMON}`,
        'HOME,POS_SELL,POS_SALE',
      ],
      [
        'QUAN_LY_CUA_HANG',
        'Quản lý cửa hàng',
        'Duyệt ca, giảm giá tay, hủy hóa đơn',
        `/api/admin/pos-shifts,/api/admin/pos-sales,/api/admin/pos-profiles,/api/admin/price-lists,${COMMON}`,
        'HOME,POS_SELL,POS_SHIFT,POS_SALE,POS_PROFILE',
      ],
      [
        'NV_SAN_TMDT',
        'Nhân viên sàn thương mại điện tử',
        'Đơn sàn, ghép mã, đối soát',
        `/api/admin/marketplace-shops,/api/admin/marketplace-orders,/api/admin/marketplace-settlements,/api/admin/products,${COMMON}`,
        'HOME,MARKETPLACE_SHOP,MARKETPLACE_ORDER,MARKETPLACE_SETTLEMENT',
      ],
      [
        'QUAN_LY_KENH',
        'Quản lý kênh phân phối',
        'Nhà phân phối, điểm bán, tồn và đơn bán ra',
        `/api/admin/distributors,/api/admin/distributor-orders,/api/admin/products,/api/admin/sales-orders,${COMMON}`,
        'HOME,DISTRIBUTOR,DISTRIBUTOR_ORDER,CUSTOMER',
      ],
    ];
    for (const [code, name, desc, paths, menu] of roles)
      await q.query(
        `INSERT INTO roles ("createdBy",code,name,description,"apiAllowPaths","permissionKeys")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::varchar,$5::text,$6::text WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = $2::varchar)`,
        [SYSTEM, code, name, desc, paths, menu],
      );
    // Nhân viên kinh doanh đi tuyến lấy đơn tại điểm bán (sell-out).
    await q.query(
      `UPDATE roles SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/distributor-orders,/api/admin/products/select-box',
              "permissionKeys" = "permissionKeys" || ',DISTRIBUTOR_ORDER'
       WHERE code IN ('NHAN_VIEN_KD','TRUONG_NHOM','GD_KINH_DOANH') AND "apiAllowPaths" NOT LIKE '%/api/admin/distributor-orders%'`,
    );
    await q.query(
      `UPDATE roles SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/pos-*,/api/admin/marketplace-*,/api/admin/distributor*',
              "permissionKeys" = "permissionKeys" || ',POS_SELL,POS_SHIFT,POS_SALE,POS_PROFILE,MARKETPLACE_SHOP,MARKETPLACE_ORDER,MARKETPLACE_SETTLEMENT,DISTRIBUTOR,DISTRIBUTOR_ORDER'
       WHERE code = 'GIAM_DOC' AND "apiAllowPaths" NOT LIKE '%/api/admin/pos-*%'`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `DELETE FROM roles WHERE code IN ('THU_NGAN','QUAN_LY_CUA_HANG','NV_SAN_TMDT','QUAN_LY_KENH')`,
    );
  }
}
