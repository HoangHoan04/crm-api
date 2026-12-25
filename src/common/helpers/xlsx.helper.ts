import { Workbook } from 'exceljs';

export interface XlsxColumn {
  header: string;
  key: string;
  width?: number;
  /** money: #,##0; date: dd/mm/yyyy; text giữ nguyên số 0 đầu của mã, điện thoại */
  type?: 'text' | 'money' | 'number' | 'date';
}

const FORMAT: Record<string, string> = {
  text: '@',
  money: '#,##0',
  number: '#,##0.##',
  date: 'dd/mm/yyyy',
};

/** Tạo tệp .xlsx một trang: dòng tiêu đề đậm, khóa dòng đầu, có bộ lọc. Trả về nội dung base64. */
export async function buildXlsx(
  sheetName: string,
  columns: XlsxColumn[],
  rows: Record<string, any>[],
): Promise<string> {
  const wb = new Workbook();
  wb.creator = 'CRM';
  const ws = wb.addWorksheet(sheetName.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(c => ({
    header: c.header,
    key: c.key,
    width: c.width ?? Math.max(12, c.header.length + 4),
    style: { numFmt: FORMAT[c.type ?? 'text'] },
  }));
  for (const r of rows)
    ws.addRow(
      Object.fromEntries(
        columns.map(c => {
          const v = r[c.key];
          if (v == null || v === '') return [c.key, null];
          if (c.type === 'money' || c.type === 'number') return [c.key, Number(v)];
          if (c.type === 'date') return [c.key, new Date(`${String(v).slice(0, 10)}T00:00:00Z`)];
          return [c.key, String(v)];
        }),
      ),
    );
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF7' } };
  if (rows.length)
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
