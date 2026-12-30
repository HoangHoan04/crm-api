import { MigrationInterface, QueryRunner } from 'typeorm';
import { adminPaths as A, changeGrants, RoleGrants } from '~/common/helpers/grant.helper';

const STAFF = {
  paths: A('inbox', 'lead-sources/select-box', 'customers/select-box', 'employees/select-box'),
  menu: ['INBOX'],
};
const MANAGER = {
  paths: [...STAFF.paths, ...A('chat-channels', 'campaigns/pagination')],
  menu: ['INBOX', 'CHAT_CHANNEL'],
};
const GRANTS: RoleGrants = {
  GIAM_DOC: MANAGER,
  GD_KINH_DOANH: MANAGER,
  MARKETING: MANAGER,
  CSKH: STAFF,
  TRUONG_NHOM: STAFF,
  NHAN_VIEN_KD: STAFF,
};

/** K-05: quyền vào hộp thư chung và cấu hình kênh chat. */
export class SeedInboxPermissions1798617100000 implements MigrationInterface {
  name = 'SeedInboxPermissions1798617100000';
  public up(q: QueryRunner) {
    return changeGrants(q, GRANTS, true);
  }
  public down(q: QueryRunner) {
    // Đường dẫn chọn danh mục là phần dùng chung, vai trò có thể đã có từ trước nên không gỡ.
    const own = Object.fromEntries(
      Object.entries(GRANTS).map(([k, g]) => [
        k,
        { menu: g.menu, paths: A('inbox', 'chat-channels') },
      ]),
    );
    return changeGrants(q, own, false);
  }
}
