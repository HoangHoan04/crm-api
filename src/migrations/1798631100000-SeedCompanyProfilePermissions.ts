import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const G = { paths: A('company-profile'), menu: ['COMPANY_PROFILE'] };
const GRANTS: RoleGrants = { GIAM_DOC: G, GD_KINH_DOANH: G };

/** K-06: quyền sửa thông tin công ty hiện trên trang gửi khách. */
export class SeedCompanyProfilePermissions1798631100000 implements MigrationInterface {
  name = 'SeedCompanyProfilePermissions1798631100000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    return changeGrants(q, GRANTS, false);
  }
}
