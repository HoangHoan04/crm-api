/** Trường giá vốn, lãi gộp; vai trò không được xem thì máy chủ bỏ hẳn khỏi kết quả (phần 12, bảng phân quyền). */
export const COST_FIELDS = new Set([
  'standardCost',
  'unitCost',
  'unitCostTotal',
  'issuedCost',
  'marginPercent',
  'grossProfit',
  'grossMargin',
  'cogs',
]);

const CAN_SEE = ['GIAM_DOC', 'GD_KINH_DOANH', 'TRUONG_NHOM', 'NHAN_VIEN_KD', 'KE_TOAN_CONG_NO'];
const CANNOT_SEE = [
  'MARKETING',
  'CSKH',
  'THU_NGAN',
  'QUAN_LY_CUA_HANG',
  'NV_SAN_TMDT',
  'QUAN_LY_KENH',
  'BAO_VE_DU_LIEU',
  'NPP_PORTAL',
  'KH_PORTAL',
];

/** Có một vai trò được xem thì xem được; chỉ toàn vai trò bị ẩn thì không. */
export const hidesCost = (roles: Set<string>) =>
  !CAN_SEE.some(r => roles.has(r)) && CANNOT_SEE.some(r => roles.has(r));

export function stripCost(value: any, depth = 0): any {
  if (value == null || typeof value !== 'object' || value instanceof Date || depth > 12)
    return value;
  if (Buffer.isBuffer(value)) return value;
  if (Array.isArray(value)) {
    value.forEach(v => stripCost(v, depth + 1));
    return value;
  }
  for (const k of Object.keys(value)) {
    if (COST_FIELDS.has(k)) delete value[k];
    else stripCost(value[k], depth + 1);
  }
  return value;
}
