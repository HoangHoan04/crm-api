import { EntityManager, In } from 'typeorm';
import { RoleEntity, UserRoleEntity } from '~/entities';

/** Mã các vai trò đang hiệu lực của người dùng. */
export async function getRoleCodes(manager: EntityManager, userId: string): Promise<Set<string>> {
  const links = await manager.find(UserRoleEntity, {
    where: { userId, isActive: true, isDeleted: false },
    select: { roleId: true },
  });
  if (!links.length) return new Set();
  const roles = await manager.find(RoleEntity, {
    where: { id: In(links.map(l => l.roleId)), isDeleted: false },
    select: { code: true },
  });
  return new Set(roles.map(r => r.code));
}

/** Vai trò nghiệp vụ dùng trong CRM-05 (được tạo sẵn bởi migration). */
export const CRM_ROLES = {
  TEAM_LEAD: 'TRUONG_NHOM',
  SALES_DIRECTOR: 'GD_KINH_DOANH',
  DIRECTOR: 'GIAM_DOC',
  CREDIT: 'KE_TOAN_CONG_NO',
} as const;
