/** Bỏ dấu để tìm "cong ty an phat" ra "Công ty An Phát". Bản SQL và bản chuỗi phải cho cùng kết quả. */
export const plainSql = (sql: string) =>
  `translate(regexp_replace(normalize(lower(${sql}), NFD), '[\u0300-\u036f]', '', 'g'), 'đ', 'd')`;
export const plainText = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
/** Mẫu LIKE chứa chuỗi đã bỏ dấu; ký tự đại diện do người dùng gõ được coi là chữ thường. */
export const plainLike = (v: string) => `%${plainText(v.trim()).replace(/[\\%_]/g, '\\$&')}%`;
