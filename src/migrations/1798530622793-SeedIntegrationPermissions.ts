import { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = ['KE_TOAN_CONG_NO', 'GIAM_DOC'];
const PATHS = ['/api/admin/bank-transactions', '/api/admin/accounting-exports'];
const MENU = ['BANK_TRANSACTION'];
const split = (s: string | null) =>
  (s ?? '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean);

/** Kế toán công nợ và giám đốc được xử lý giao dịch ngân hàng và xuất bút toán. */
export class SeedIntegrationPermissions1798530622793 implements MigrationInterface {
  name = 'SeedIntegrationPermissions1798530622793';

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
