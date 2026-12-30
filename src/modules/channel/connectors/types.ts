/** Mã truy cập của một gian hàng; lưu dạng đã mã hóa. */
export interface ShopCredentials {
  accessToken: string;
  refreshToken?: string;
  /** Mốc hết hạn, mili giây. */
  accessExpiresAt: number;
  refreshExpiresAt?: number;
  /** Mã gian hàng ở phía sàn. */
  externalShopId?: string;
  /** TikTok Shop: mã gian hàng dạng mã hóa, bắt buộc trong mọi lệnh gọi. */
  shopCipher?: string;
  /** Tiki: ứng dụng riêng của người bán. */
  clientId?: string;
  clientSecret?: string;
}

export interface PulledLine {
  platformSku: string;
  itemName: string;
  qty: number;
  /** Giá niêm yết một đơn vị, trước phần người bán giảm. */
  unitPrice: number;
  /** Tổng người bán giảm của dòng; không gồm phần sàn trợ giá. */
  sellerDiscount: number;
  platformItemId?: string;
  platformModelId?: string;
}

export interface PulledOrder {
  platformOrderNo: string;
  orderedAt: string;
  buyerName?: string;
  /** Trạng thái nội bộ; trống khi trạng thái của sàn không làm đổi đơn (ví dụ đang xin hủy). */
  status?: string;
  lines: PulledLine[];
}

export interface StockPushItem {
  platformSku: string;
  platformItemId?: string;
  platformModelId?: string;
  quantity: number;
}
export interface StockPushResult {
  platformSku: string;
  ok: boolean;
  error?: string;
}

export interface PulledSettlementLine {
  platformOrderNo: string;
  saleAmount: number;
  platformFee: number;
  shippingFee: number;
  otherFee: number;
  netAmount: number;
}
/** Một kỳ sàn trả tiền; settlementNo phải cố định để đọc lại không ghi trùng. */
export interface PulledSettlement {
  settlementNo: string;
  periodFrom: string;
  periodTo: string;
  paidAt?: string;
  lines: PulledSettlementLine[];
}

export interface MarketplaceConnector {
  /** Biến môi trường còn thiếu; rỗng là đủ. */
  missingConfig(): string[];
  /** oauth: người bán bấm cấp quyền trên sàn; credentials: nhập mã ứng dụng riêng của người bán. */
  readonly mode: 'oauth' | 'credentials';
  authorizeUrl?(state: string, callbackBase: string): string;
  exchange(q: Record<string, string>): Promise<ShopCredentials>;
  refresh(c: ShopCredentials): Promise<ShopCredentials>;
  /** Đơn có thay đổi trong khoảng [from, to). */
  fetchOrders(c: ShopCredentials, from: Date, to: Date): Promise<PulledOrder[]>;
  /** Các kỳ sàn đã trả tiền từ mốc `from`, bỏ qua kỳ đã có. Sàn không có lệnh này thì để trống. */
  fetchSettlements?(
    c: ShopCredentials,
    from: Date,
    known: Set<string>,
  ): Promise<PulledSettlement[]>;
  pushStock(
    c: ShopCredentials,
    items: StockPushItem[],
    warehouseCode?: string,
  ): Promise<StockPushResult[]>;
}

/** Lỗi do sàn trả về, đã rút gọn để hiện cho người dùng; không chứa mã truy cập. */
export class ConnectorError extends Error {
  constructor(
    message: string,
    /** Mã truy cập không còn dùng được, phải cấp quyền lại. */
    readonly unauthorized = false,
  ) {
    super(message.slice(0, 400));
  }
}
