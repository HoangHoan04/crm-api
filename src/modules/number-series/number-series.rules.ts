/** Tiền tố mặc định theo loại chứng từ. */
export const DOC_PREFIX = {
  customer: 'KH',
  lead: 'TN',
  opportunity: 'CH',
  quotation: 'BG',
  salesOrder: 'DH',
  ticket: 'YC',
  campaign: 'CD',
  dataRequest: 'DL',
  posShift: 'CA',
  posSale: 'BL',
  distributorOrder: 'DP',
  contract: 'HDB',
  invoice: 'HDN',
  creditNote: 'HDG',
  payment: 'PT',
  refund: 'PC',
  salesReturn: 'TH',
  route: 'TU',
  call: 'CG',
  callList: 'DSG',
  automation: 'KB',
  warrantyClaim: 'BH',
  recurringOrder: 'DK',
} as const;

export type DocType = keyof typeof DOC_PREFIX;

/** Kỳ đánh số theo tháng: 2612 cho tháng 12/2026. */
export function periodKeyOf(date: Date): string {
  return `${String(date.getFullYear()).slice(-2)}${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatNumber(prefix: string, periodKey: string, value: number, padding: number) {
  return `${prefix}${periodKey}-${String(value).padStart(padding, '0')}`;
}
