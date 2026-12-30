import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const GRANTS: RoleGrants = {
  GIAM_DOC: { paths: A('promotions'), menu: ['PROMOTION'] },
  GD_KINH_DOANH: { paths: A('promotions'), menu: ['PROMOTION'] },
  MARKETING: { paths: A('promotions', 'products/select-box'), menu: ['PROMOTION'] },
  QUAN_LY_CUA_HANG: {
    paths: A('promotions', 'customer-groups/select-box'),
    menu: ['PROMOTION'],
  },
};

/** K-04: quyền vào màn khuyến mại. */
export class SeedPromotionPermissions1798616000000 implements MigrationInterface {
  name = 'SeedPromotionPermissions1798616000000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    return changeGrants(q, GRANTS, false);
  }
}
