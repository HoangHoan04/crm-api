/**
 * Chuẩn hóa số điện thoại Việt Nam về dạng 0xxxxxxxxx để kiểm tra trùng.
 * "+84 912 345 678", "84912345678", "0912.345.678" đều thành "0912345678".
 * Trả về null nếu không còn chữ số nào.
 */
export function normalizePhone(value?: string | null): string | null {
  if (!value) return null;
  let digits = value.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('84') && digits.length >= 11) digits = '0' + digits.slice(2);
  if (!digits.startsWith('0') && digits.length === 9) digits = '0' + digits;
  return digits;
}

/** Chuẩn hóa email để so trùng: bỏ khoảng trắng, chữ thường. */
export function normalizeEmail(value?: string | null): string | null {
  const v = value?.trim().toLowerCase();
  return v || null;
}
