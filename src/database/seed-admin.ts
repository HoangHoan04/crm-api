import 'dotenv/config';
import { hash } from 'bcrypt';
import { Client } from 'pg';

/**
 * Tạo tài khoản quản trị đầu tiên kèm hồ sơ nhân viên (để admin có thể phụ trách khách hàng).
 * Đọc ADMIN_USERNAME / ADMIN_PASSWORD từ .env. Chạy lại an toàn: đã có thì bỏ qua.
 */
const SYSTEM = '00000000-0000-0000-0000-000000000000';
const isTrue = (v?: string) => v?.toLowerCase() === 'true' || v === '1';

async function main() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) {
    console.error('❌ Đặt ADMIN_PASSWORD (ít nhất 8 ký tự) trong .env trước khi chạy.');
    process.exit(1);
  }
  const client = new Client({
    host: process.env.DB_PRIMARY_HOST,
    port: +(process.env.DB_PRIMARY_PORT || 5432),
    user: process.env.DB_PRIMARY_USERNAME,
    password: process.env.DB_PRIMARY_PASSWORD,
    database: process.env.DB_PRIMARY_DATABASE,
    ssl: isTrue(process.env.DB_PRIMARY_SSL)
      ? { rejectUnauthorized: isTrue(process.env.DB_PRIMARY_SSL_REJECT_UNAUTHORIZED) }
      : undefined,
  });
  await client.connect();
  try {
    const exist = await client.query(`SELECT 1 FROM "users" WHERE "username" = $1`, [username]);
    if (exist.rowCount) {
      console.log(`✅ Tài khoản "${username}" đã tồn tại, bỏ qua.`);
      return;
    }
    await client.query('BEGIN');
    const emp = await client.query(
      `INSERT INTO "employees" ("createdBy","code","fullName","gender","phone")
       VALUES ($1,'NV0001','Quản trị hệ thống','other','0000000000') RETURNING "id"`,
      [SYSTEM],
    );
    await client.query(
      `INSERT INTO "users" ("createdBy","username","password","isAdmin","employeeId")
       VALUES ($1,$2,$3,true,$4)`,
      [SYSTEM, username, await hash(password, 10), emp.rows[0].id],
    );
    await client.query('COMMIT');
    console.log(`✅ Đã tạo tài khoản quản trị "${username}".`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    await client.end();
  }
}

void main();
