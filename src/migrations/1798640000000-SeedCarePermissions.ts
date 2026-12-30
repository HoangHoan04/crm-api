import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const ALL = A('canned-answers', 'customer-tiers');
const MANAGER = {
  paths: [...ALL, ...A('knowledge', 'nps-surveys', 'membership')],
  menu: ['KNOWLEDGE', 'NPS_SURVEY', 'MEMBERSHIP'],
};
const GRANTS: RoleGrants = {
  GIAM_DOC: MANAGER,
  GD_KINH_DOANH: MANAGER,
  MARKETING: MANAGER,
  CSKH: {
    paths: [...ALL, ...A('knowledge', 'nps-surveys')],
    menu: ['KNOWLEDGE', 'NPS_SURVEY'],
  },
  TRUONG_NHOM: { paths: ALL },
  NHAN_VIEN_KD: { paths: ALL },
  KE_TOAN_CONG_NO: { paths: A('customer-tiers') },
  THU_NGAN: { paths: A('customer-tiers') },
  QUAN_LY_CUA_HANG: { paths: A('customer-tiers') },
};

/** K-07, K-09, K-11: quyền kho kiến thức, khảo sát NPS, hạng thành viên. */
export class SeedCarePermissions1798640000000 implements MigrationInterface {
  name = 'SeedCarePermissions1798640000000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    return changeGrants(q, GRANTS, false);
  }
}
