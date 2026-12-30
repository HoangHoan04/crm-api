/** Trường tùy chỉnh: Core giữ định nghĩa, CRM giữ giá trị trong cột customData (mục 12 giao ước). */
export interface CustomField {
  code: string;
  label: string;
  type: string;
  required?: boolean;
  options?: ({ value: string; label: string } | string)[] | null;
  min?: number | null;
  max?: number | null;
  maxLength?: number | null;
  help?: string | null;
  section?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export const optionValues = (f: CustomField) =>
  (f.options ?? []).map(o => (typeof o === 'string' ? o : o.value));
const blank = (v: unknown) => v === undefined || v === null || v === '';

function check(f: CustomField, v: any): { value?: unknown; error?: string } {
  const err = (m: string) => ({ error: `${f.label} ${m}` });
  switch (f.type) {
    case 'number':
    case 'money': {
      const n = Number(v);
      if (typeof v === 'boolean' || typeof v === 'object' || !Number.isFinite(n))
        return err('phải là số');
      if (!blank(f.min) && n < Number(f.min)) return err(`không được nhỏ hơn ${f.min}`);
      if (!blank(f.max) && n > Number(f.max)) return err(`không được lớn hơn ${f.max}`);
      return { value: n };
    }
    case 'bool':
      return typeof v === 'boolean' ? { value: v } : err('phải là có hoặc không');
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(String(v)))
        ? { value: v }
        : err('phải là ngày');
    case 'select':
      return optionValues(f).includes(v) ? { value: v } : err('không nằm trong danh sách');
    case 'multiselect':
      return Array.isArray(v) && v.every(x => optionValues(f).includes(x))
        ? { value: [...new Set(v)] }
        : err('không nằm trong danh sách');
    default: {
      if (typeof v !== 'string') return err('phải là chữ');
      const s = v.trim();
      if (s.length > (f.maxLength || (f.type === 'textarea' ? 5000 : 500))) return err('quá dài');
      if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
        return err('không đúng dạng email');
      if (f.type === 'phone' && !/^\+?[\d\s.()-]{8,20}$/.test(s))
        return err('không đúng dạng số điện thoại');
      // Chỉ nhận http(s) để không lưu đường dẫn chạy mã.
      if (f.type === 'url' && !/^https?:\/\/\S+$/i.test(s)) return err('phải bắt đầu bằng http');
      return { value: s };
    }
  }
}

/** Kiểm theo định nghĩa, bỏ khóa lạ, giữ giá trị của trường đã ngừng dùng. */
export function mergeCustomData(
  fields: CustomField[],
  current: Record<string, unknown> | null,
  input: Record<string, unknown>,
) {
  const errors: string[] = [];
  const data: Record<string, unknown> = { ...(current ?? {}) };
  for (const f of fields.filter(x => x.isActive !== false)) {
    const v = f.code in input ? input[f.code] : current?.[f.code];
    if (blank(v) || (Array.isArray(v) && !v.length)) {
      if (f.required) errors.push(`${f.label} là bắt buộc`);
      delete data[f.code];
      continue;
    }
    if (!(f.code in input)) continue;
    const r = check(f, v);
    if (r.error) errors.push(r.error);
    else data[f.code] = r.value;
  }
  return { data, errors };
}
