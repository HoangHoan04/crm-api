import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const SYSTEM = '00000000-0000-0000-0000-000000000000';
const STAFF = { paths: A('customer-accounts'), menu: [] as string[] };
const GRANTS: RoleGrants = {
  GIAM_DOC: STAFF,
  GD_KINH_DOANH: STAFF,
  TRUONG_NHOM: STAFF,
  NHAN_VIEN_KD: STAFF,
  CSKH: STAFF,
};

/** K-14: vai trò cổng khách hàng và quyền cấp tài khoản cổng. */
export class SeedCustomerPortal1798640400000 implements MigrationInterface {
  name = 'SeedCustomerPortal1798640400000';
  public async up(q: QueryRunner) {
    await changeGrants(q, GRANTS, true);
    await q.query(
      `INSERT INTO roles ("createdBy", code, name, description, "apiAllowPaths", "permissionKeys")
       SELECT $1::uuid, 'KH_PORTAL', 'Cổng khách hàng', 'Tài khoản của khách: chỉ thấy đơn, công nợ, bảo hành và yêu cầu của mình', '/api/admin/customer-portal', 'PORTAL'
        WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = 'KH_PORTAL')`,
      [SYSTEM],
    );
  }
  public async down(q: QueryRunner) {
    await changeGrants(q, GRANTS, false);
    await q.query(
      `DELETE FROM roles WHERE code = 'KH_PORTAL' AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur."roleId" = roles.id)`,
    );
  }
}
