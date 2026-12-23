import { EntityManager } from 'typeorm';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { UserDto } from '~/dto';

/** Vai trò được giảm giá tay, hủy hóa đơn, duyệt ca (QT-56, QT-67, QT-68). */
export const STORE_MANAGER_ROLES = ['QUAN_LY_CUA_HANG', 'GIAM_DOC'];

export async function isStoreManager(manager: EntityManager, user: UserDto) {
  if (user.isAdmin) return true;
  const codes = await getRoleCodes(manager, user.id);
  return STORE_MANAGER_ROLES.some(c => codes.has(c));
}
