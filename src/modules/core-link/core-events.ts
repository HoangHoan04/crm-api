/** Loại thông báo của CRM khi gửi sang Core (mục 11 giao ước). */
const EVENTS: Record<string, { name: string; category: string; priority?: string }> = {
  approval: { name: 'Việc duyệt', category: 'APPROVAL', priority: 'HIGH' },
  task: { name: 'Việc được giao', category: 'TASK' },
  lead: { name: 'Khách tiềm năng', category: 'TASK' },
  order: { name: 'Đơn hàng', category: 'INFO' },
  ticket: { name: 'Phiếu hỗ trợ', category: 'TASK' },
  sla: { name: 'Sắp hoặc đã quá hạn phục vụ', category: 'WARNING', priority: 'HIGH' },
  call: { name: 'Cuộc gọi', category: 'INFO' },
  message: { name: 'Tin nhắn của khách', category: 'TASK' },
  system: { name: 'Thông báo hệ thống', category: 'SYSTEM' },
};
const DETAIL: Record<string, string> = {
  lead: '/sales/leads/detail/',
  opportunity: '/sales/opportunities/detail/',
  quotation: '/sales/quotations/detail/',
  sales_order: '/sales/orders/detail/',
  ticket: '/support/tickets/detail/',
  inbox: '/engagement/inbox?id=',
  customer: '/customers/list/detail/',
};
const LIST: Record<string, string> = {
  activity: '/engagement/activities',
  call: '/calls/logs',
  distributor_order: '/channels/distributor-orders',
};

export const CORE_EVENTS = Object.entries(EVENTS).map(([k, e]) => ({
  code: `crm.${k}`,
  name: e.name,
  channels: ['IN_APP', 'PUSH'],
  priority: e.priority ?? 'NORMAL',
}));

export function coreNotice(
  n: { id: string; kind: string; title: string; body?: string; refType?: string; refId?: string },
  coreUserId: string,
) {
  const e = EVENTS[n.kind] ?? EVENTS.system;
  const url = !n.refType
    ? '/'
    : DETAIL[n.refType] && n.refId
      ? DETAIL[n.refType] + n.refId
      : (LIST[n.refType] ?? '/');
  return {
    event: `crm.${EVENTS[n.kind] ? n.kind : 'system'}`,
    recipients: [coreUserId],
    title: n.title,
    body: n.body ?? '',
    url,
    category: e.category,
    priority: e.priority ?? 'NORMAL',
    entityType: n.refType?.toUpperCase() ?? null,
    entityId: n.refId ?? null,
    idempotencyKey: `crm-${n.id}`,
  };
}
