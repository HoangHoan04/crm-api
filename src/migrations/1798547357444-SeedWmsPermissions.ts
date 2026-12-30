import { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = ['GIAM_DOC', 'GD_KINH_DOANH'];
const PATHS = ['/api/admin/wms'];
const MENU = ['WMS_LINK'];
const split = (s: string | null) =>
  (s ?? '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean);

/** Giám đốc và giám đốc kinh doanh xem được trang nối Kho vận. */
export class SeedWmsPermissions1798547357444 implements MigrationInterface {
  name = 'SeedWmsPermissions1798547357444';

  private async each(q: QueryRunner, fn: (cur: string[], own: string[]) => string[]) {
    for (const code of ROLES) {
      const [r] = await q.query(
        `SELECT id, "apiAllowPaths", "permissionKeys" FROM roles WHERE code = $1 AND "isDeleted" = false`,
        [code],
      );
      if (r)
        await q.query(
          `UPDATE roles SET "apiAllowPaths" = $2, "permissionKeys" = $3 WHERE id = $1`,
          [
            r.id,
            fn(split(r.apiAllowPaths), PATHS).join(','),
            fn(split(r.permissionKeys), MENU).join(','),
          ],
        );
    }
  }

  public up(q: QueryRunner): Promise<void> {
    return this.each(q, (cur, own) => [...new Set([...cur, ...own])]);
  }

  public down(q: QueryRunner): Promise<void> {
    return this.each(q, (cur, own) => cur.filter(x => !own.includes(x)));
  }
}
