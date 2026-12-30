import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const EACH = { paths: A('my-calendar'), menu: ['MY_CALENDAR'] };
const GRANTS: RoleGrants = Object.fromEntries(
  ['GIAM_DOC', 'GD_KINH_DOANH', 'TRUONG_NHOM', 'NHAN_VIEN_KD', 'CSKH', 'MARKETING'].map(r => [
    r,
    EACH,
  ]),
);

/** K-08: ai có hoạt động thì được nối lịch của mình. */
export class SeedCalendarPermissions1798640100000 implements MigrationInterface {
  name = 'SeedCalendarPermissions1798640100000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    return changeGrants(q, GRANTS, false);
  }
}
