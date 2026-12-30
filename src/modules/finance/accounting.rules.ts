/** Bút toán chuyển sang sổ kế toán, viết thuần để kiểm thử. Số tài khoản đổi được bằng biến môi trường. */
const acc = (key: string, def: string) => process.env[`ACC_${key}`]?.trim() || def;
export const accounts = () => ({
  receivable: acc('RECEIVABLE', '131'),
  revenue: acc('REVENUE', '5111'),
  returns: acc('RETURNS', '5212'),
  vat: acc('VAT_OUT', '33311'),
  cash: acc('CASH', '1111'),
  bank: acc('BANK', '1121'),
});

export interface JournalLine {
  debit: string;
  credit: string;
  amount: number;
  note: string;
}

export function invoiceJournal(
  i: { kind: string; subtotal: number; taxAmount: number; adjustmentType?: string | null },
  a = accounts(),
): JournalLine[] {
  const s = Number(i.subtotal);
  const t = Number(i.taxAmount);
  const rows: JournalLine[] =
    i.kind === 'credit_note'
      ? [
          i.adjustmentType
            ? {
                debit: a.revenue,
                credit: a.receivable,
                amount: s,
                note: 'Điều chỉnh giảm doanh thu',
              }
            : { debit: a.returns, credit: a.receivable, amount: s, note: 'Hàng bán bị trả lại' },
          { debit: a.vat, credit: a.receivable, amount: t, note: 'Giảm thuế GTGT đầu ra' },
        ]
      : [
          { debit: a.receivable, credit: a.revenue, amount: s, note: 'Doanh thu bán hàng' },
          { debit: a.receivable, credit: a.vat, amount: t, note: 'Thuế GTGT đầu ra' },
        ];
  return rows.filter(r => r.amount !== 0);
}

/** Bù trừ (offset) không có dòng tiền nên không sinh bút toán. */
export function paymentJournal(
  p: { kind: string; method: string; amount: number },
  a = accounts(),
): JournalLine[] {
  const amount = Math.abs(Number(p.amount));
  if (p.method === 'offset' || !amount) return [];
  const money = p.method === 'cash' ? a.cash : a.bank;
  return p.kind === 'refund'
    ? [{ debit: a.receivable, credit: money, amount, note: 'Hoàn tiền cho khách' }]
    : [{ debit: money, credit: a.receivable, amount, note: 'Thu tiền khách hàng' }];
}
