import { QueryRunner } from 'typeorm';

export type RoleGrants = Record<string, { paths?: string[]; menu?: string[] }>;
export const adminPaths = (...p: string[]) => p.map(x => `/api/admin/${x}`);

const split = (s: string | null) =>
  (s ?? '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean);

/** Dùng trong migration: thêm hoặc gỡ đường dẫn và menu của các vai trò có sẵn, giữ nguyên phần đã chỉnh tay. */
export async function changeGrants(q: QueryRunner, grants: RoleGrants, add: boolean) {
  const merge = (cur: string[], own: string[]) =>
    (add ? [...new Set([...cur, ...own])] : cur.filter(x => !own.includes(x))).join(',');
  for (const [code, g] of Object.entries(grants)) {
    const [r] = await q.query(
      `SELECT id, "apiAllowPaths", "permissionKeys" FROM roles WHERE code = $1 AND "isDeleted" = false`,
      [code],
    );
    if (r)
      await q.query(`UPDATE roles SET "apiAllowPaths" = $2, "permissionKeys" = $3 WHERE id = $1`, [
        r.id,
        merge(split(r.apiAllowPaths), g.paths ?? []),
        merge(split(r.permissionKeys), g.menu ?? []),
      ]);
  }
}
