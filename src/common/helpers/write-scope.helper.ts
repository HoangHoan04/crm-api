const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const RE = new RegExp(
  `/admin/(customers|leads|opportunities|quotations|sales-orders)/(?:(contacts|activate|deactivate)/)?(${UUID})(/[^?]*)?(?:\\?|$)`,
  'i',
);
const TABLES: Record<string, string> = {
  customers: 'customers',
  leads: 'leads',
  opportunities: 'opportunities',
  quotations: 'quotations',
  'sales-orders': 'sales_orders',
};

/**
 * Lệnh ghi vào hồ sơ có người phụ trách: trả câu truy vấn lấy người phụ trách để kiểm phạm vi (QT-58).
 * Trả null khi lệnh không thuộc diện kiểm. Nhận cơ hội từ bể chung là ngoại lệ vì hồ sơ đang của người khác.
 */
export function writeScopeTarget(method: string, url: string) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) return null;
  let path = url;
  try {
    path = decodeURIComponent(url.split('?')[0]);
  } catch {
    /* đường dẫn hỏng thì khung sẽ tự báo lỗi */
  }
  const m = RE.exec(path.replace(/\/{2,}/g, '/'));
  if (!m) return null;
  const resource = m[1].toLowerCase();
  const id = m[3].toLowerCase();
  if (resource === 'opportunities' && /^\/claim\/?$/i.test(m[4] ?? '')) return null;
  if (resource === 'customers' && m[2]?.toLowerCase() === 'contacts')
    return {
      id,
      sql: `SELECT c."ownerEmployeeId" AS owner FROM contacts k JOIN customers c ON c.id = k."customerId" WHERE k.id = $1`,
    };
  return { id, sql: `SELECT "ownerEmployeeId" AS owner FROM ${TABLES[resource]} WHERE id = $1` };
}
