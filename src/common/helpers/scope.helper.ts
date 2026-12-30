import { EntityManager } from 'typeorm';
import { UserDto } from '~/dto';
import { getRoleCodes } from './role.helper';

/**
 * Phạm vi dữ liệu kiểm ở máy chủ (QT-58), áp cho danh sách, tìm kiếm, báo cáo, xuất tệp.
 * - Nhân viên kinh doanh: dữ liệu mình phụ trách.
 * - Trưởng nhóm: dữ liệu cả nhóm mình dẫn và nhóm mình thuộc.
 * - Các vai trò cần thấy toàn công ty (giám đốc, kế toán, CSKH, tiếp thị…) và quản trị: tất cả.
 * Người không có vai trò nào trong danh sách giới hạn thì thấy tất cả (giữ hành vi cũ cho vai trò tùy chỉnh).
 */
export const SCOPE_OWN_ROLES = ['NHAN_VIEN_KD'];
export const SCOPE_TEAM_ROLES = ['TRUONG_NHOM'];
export const SCOPE_ALL_ROLES = [
  'GIAM_DOC',
  'GD_KINH_DOANH',
  'KE_TOAN_CONG_NO',
  'CSKH',
  'MARKETING',
  'BAO_VE_DU_LIEU',
  'QUAN_LY_KENH',
  'NV_SAN_TMDT',
  'THU_NGAN',
  'QUAN_LY_CUA_HANG',
];

export type Scope = { all: true; employeeIds: string[] } | { all: false; employeeIds: string[] };

export async function scopeOf(manager: EntityManager, user: UserDto): Promise<Scope> {
  if (user.isAdmin) return { all: true, employeeIds: [] };
  const roles = await getRoleCodes(manager, user.id);
  if (SCOPE_ALL_ROLES.some(r => roles.has(r))) return { all: true, employeeIds: [] };
  const isTeam = SCOPE_TEAM_ROLES.some(r => roles.has(r));
  const isOwn = SCOPE_OWN_ROLES.some(r => roles.has(r));
  if (!isTeam && !isOwn) return { all: true, employeeIds: [] };
  const me = user.employeeId ? [user.employeeId] : ['00000000-0000-0000-0000-000000000000'];
  if (!isTeam || !user.employeeId) return { all: false, employeeIds: me };
  const rows: { employeeId: string }[] = await manager.query(
    `SELECT DISTINCT m."employeeId" FROM sales_team_members m
       JOIN sales_teams t ON t.id = m."teamId" AND t."isDeleted" = false
      WHERE m."isDeleted" = false
        AND (t."leaderEmployeeId" = $1 OR t.id IN (SELECT "teamId" FROM sales_team_members WHERE "employeeId" = $1 AND "isDeleted" = false))`,
    [user.employeeId],
  );
  return { all: false, employeeIds: [...new Set([...me, ...rows.map(r => r.employeeId)])] };
}

/** Thêm điều kiện phạm vi vào truy vấn: cột người phụ trách nằm trong phạm vi. */
export async function applyScope(
  qb: { andWhere: (sql: string, p?: any) => any },
  manager: EntityManager,
  user: UserDto,
  column: string,
  allowNull = false,
) {
  const s = await scopeOf(manager, user);
  if (s.all) return s;
  qb.andWhere(
    allowNull
      ? `(${column} IN (:...scopeIds) OR ${column} IS NULL)`
      : `${column} IN (:...scopeIds)`,
    { scopeIds: s.employeeIds },
  );
  return s;
}

/** Kiểm một bản ghi có trong phạm vi không. */
export async function inScope(
  manager: EntityManager,
  user: UserDto,
  ownerEmployeeId?: string | null,
) {
  const s = await scopeOf(manager, user);
  return s.all || (!!ownerEmployeeId && s.employeeIds.includes(ownerEmployeeId));
}

/** Khách có thuộc phạm vi của người dùng không (hóa đơn, công nợ, hạn mức… đi theo khách). */
export async function customerInScope(manager: EntityManager, user: UserDto, customerId: string) {
  const s = await scopeOf(manager, user);
  if (s.all) return true;
  const [r] = await manager.query(
    `SELECT 1 FROM customers c WHERE c.id = $1 AND (c."ownerEmployeeId" = ANY($2::uuid[])
        OR EXISTS (SELECT 1 FROM sales_orders o WHERE o."customerId" = c.id AND o."isDeleted" = false AND o."ownerEmployeeId" = ANY($2::uuid[])))`,
    [customerId, s.employeeIds],
  );
  return !!r;
}
