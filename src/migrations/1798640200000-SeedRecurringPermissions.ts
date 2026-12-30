import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const STAFF = {
  paths: A('recurring-orders', 'purchase-forecasts'),
  menu: ['RECURRING_ORDER', 'PURCHASE_FORECAST'],
};
const MANAGER = {
  paths: [...STAFF.paths, ...A('purchase-forecast-settings')],
  menu: STAFF.menu,
};
const GRANTS: RoleGrants = {
  GIAM_DOC: MANAGER,
  GD_KINH_DOANH: MANAGER,
  TRUONG_NHOM: STAFF,
  NHAN_VIEN_KD: STAFF,
  CSKH: { paths: A('purchase-forecasts'), menu: ['PURCHASE_FORECAST'] },
};

/** K-15, K-16: quyền đơn định kỳ và dự đoán mua lại. */
export class SeedRecurringPermissions1798640200000 implements MigrationInterface {
  name = 'SeedRecurringPermissions1798640200000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    return changeGrants(q, GRANTS, false);
  }
}
