import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const STAFF = { paths: A('ai', 'call-scores'), menu: [] as string[] };
const MANAGER = { paths: A('ai', 'call-scores'), menu: ['CALL_QUALITY'] };
const BOSS = {
  paths: [...MANAGER.paths, ...A('ai-settings')],
  menu: ['CALL_QUALITY', 'AI_SETTING'],
};
const GRANTS: RoleGrants = {
  GIAM_DOC: BOSS,
  GD_KINH_DOANH: BOSS,
  TRUONG_NHOM: MANAGER,
  NHAN_VIEN_KD: STAFF,
  CSKH: STAFF,
};

/** K-12, K-13, K-20: quyền dùng trợ lý AI. */
export class SeedAssistantPermissions1798640300000 implements MigrationInterface {
  name = 'SeedAssistantPermissions1798640300000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    return changeGrants(q, GRANTS, false);
  }
}
