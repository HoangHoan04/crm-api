export const BaseEnum = {
  GENDER: {
    MALE: {
      id: 'M',
      code: 'MALE',
      labelKey: 'enum.gender.male',
    },
    FEMALE: {
      id: 'F',
      code: 'FEMALE',
      labelKey: 'enum.gender.female',
    },
    OTHER: {
      id: 'O',
      code: 'OTHER',
      labelKey: 'enum.gender.other',
    },
  },

  SSO_TYPE: {
    SYSTEM: {
      code: 'SYSTEM',
      labelKey: 'enum.sso_type.system',
    },
    GOOGLE: {
      code: 'GOOGLE',
      labelKey: 'enum.sso_type.google',
    },
    FACEBOOK: {
      code: 'FACEBOOK',
      labelKey: 'enum.sso_type.facebook',
    },
    TWITTER: {
      code: 'TWITTER',
      labelKey: 'enum.sso_type.twitter',
    },
  },

  DAY_OF_WEEK: {
    MONDAY: {
      code: 'MONDAY',
      labelKey: 'enum.day_of_week.monday',
    },
    TUESDAY: {
      code: 'TUESDAY',
      labelKey: 'enum.day_of_week.tuesday',
    },
    WEDNESDAY: {
      code: 'WEDNESDAY',
      labelKey: 'enum.day_of_week.wednesday',
    },
    THURSDAY: {
      code: 'THURSDAY',
      labelKey: 'enum.day_of_week.thursday',
    },
    FRIDAY: {
      code: 'FRIDAY',
      labelKey: 'enum.day_of_week.friday',
    },
    SATURDAY: {
      code: 'SATURDAY',
      labelKey: 'enum.day_of_week.saturday',
    },
    SUNDAY: {
      code: 'SUNDAY',
      labelKey: 'enum.day_of_week.sunday',
    },
  },

  ACTION_LOG: {
    CREATE: {
      code: 'CREATE',
      labelKey: 'enum.action_log.create',
      color: '#10B981',
    },
    UPDATE: {
      code: 'UPDATE',
      labelKey: 'enum.action_log.update',
      color: '#3B82F6',
    },
    DELETE: {
      code: 'DELETE',
      labelKey: 'enum.action_log.delete',
      color: '#EF4444',
    },
    VIEW: {
      code: 'VIEW',
      labelKey: 'enum.action_log.view',
      color: '#8B5CF6',
    },
    DEACTIVATE: {
      code: 'DEACTIVATE',
      labelKey: 'enum.action_log.deactivate',
      color: '#EF4444',
    },
    ACTIVATE: {
      code: 'ACTIVATE',
      labelKey: 'enum.action_log.activate',
      color: '#10B981',
    },
    SEND_APPROVE: {
      code: 'SEND_APPROVE',
      labelKey: 'enum.action_log.send_approve',
      color: '#F59E0B',
    },
    APPROVE: {
      code: 'APPROVE',
      labelKey: 'enum.action_log.approve',
      color: '#10B981',
    },
    IMPORT: {
      code: 'IMPORT',
      labelKey: 'enum.action_log.import',
      color: '#10B981',
    },
    EXPORT: {
      code: 'EXPORT',
      labelKey: 'enum.action_log.export',
      color: '#10B981',
    },
    REJECT: {
      code: 'REJECT',
      labelKey: 'enum.action_log.reject',
      color: '#EF4444',
    },
    HIDE: {
      code: 'HIDE',
      labelKey: 'enum.action_log.hide',
      color: '#EF4444',
    },
    SHOW: {
      code: 'SHOW',
      labelKey: 'enum.action_log.show',
      color: '#10B981',
    },
    REFRESH_TOKEN: {
      code: 'REFRESH_TOKEN',
      labelKey: 'enum.action_log.refresh_token',
      color: '#10B981',
    },
    RENEW: {
      code: 'RENEW',
      labelKey: 'enum.action_log.renew',
      color: '#10B981',
    },
  },

  SITE: {
    CUSTOMER: {
      code: 'CUSTOMER',
      labelKey: 'enum.site.customer',
      color: '#3B82F6',
    },
    ADMIN: {
      code: 'ADMIN',
      labelKey: 'enum.site.admin',
      color: '#8B5CF6',
    },
    ACADEMY: {
      code: 'ACADEMY',
      labelKey: 'enum.site.academy',
      color: '#14B8A6',
    },
  },

  CLIENT_TYPE: {
    WEB_ADMIN: {
      code: 'WEB_ADMIN',
      labelKey: 'enum.client_type.web_admin',
      color: '#3B82F6',
    },
    WEB_CUSTOMER: {
      code: 'WEB_CUSTOMER',
      labelKey: 'enum.client_type.web_customer',
      color: '#8B5CF6',
    },
    MOBILE: {
      code: 'MOBILE',
      labelKey: 'enum.client_type.mobile',
      color: '#10B981',
    },
  },

  COURT_TYPE: {
    OUTDOOR: {
      code: 'OUTDOOR',
      labelKey: 'enum.court_type.outdoor',
      color: '#10B981',
    },
    COVERED: {
      code: 'COVERED',
      labelKey: 'enum.court_type.covered',
      color: '#3B82F6',
    },
    CENTRAL_COURTYARD: {
      code: 'CENTRAL_COURTYARD',
      labelKey: 'enum.court_type.central_courtyard',
      color: '#8B5CF6',
    },
  },

  BANNER_TYPE: {
    HOME: {
      code: 'HOME',
      labelKey: 'enum.banner_type.home',
      color: '#3B82F6',
    },
    PROMO: {
      code: 'PROMO',
      labelKey: 'enum.banner_type.promo',
      color: '#F97316',
    },
    POPUP: {
      code: 'POPUP',
      labelKey: 'enum.banner_type.popup',
      color: '#8B5CF6',
    },
  },

  BANNER_STATUS: {
    NEW: {
      code: 'NEW',
      labelKey: 'enum.banner_status.new',
      color: '#3B82F6',
    },
    WAIT_APPROVAL: {
      code: 'WAIT_APPROVAL',
      labelKey: 'enum.banner_status.wait_approval',
      color: '#F97316',
    },
    APPROVED: {
      code: 'APPROVED',
      labelKey: 'enum.banner_status.approved',
      color: '#10B981',
    },
    EXPIRED: {
      code: 'EXPIRED',
      labelKey: 'enum.banner_status.expired',
      color: '#EF4444',
    },
  },

  NEWS_TYPE: {
    NEWS: {
      code: 'NEWS',
      name: 'Tin tức',
      labelKey: 'enum.news_type.news',
      color: '#3B82F6',
    },
    EVENT: {
      code: 'EVENT',
      name: 'Sự kiện',
      labelKey: 'enum.news_type.event',
      color: '#8B5CF6',
    },
    PROMOTION: {
      code: 'PROMOTION',
      name: 'Khuyến mãi',
      labelKey: 'enum.news_type.promotion',
      color: '#F97316',
    },
  },

  NEWS_STATUS: {
    NEW: {
      code: 'NEW',
      name: 'Mới tạo',
      labelKey: 'enum.news_status.new',
      color: '#3B82F6',
    },
    WAIT_APPROVAL: {
      code: 'WAIT_APPROVAL',
      name: 'Chờ duyệt',
      labelKey: 'enum.news_status.wait_approval',
      color: '#F97316',
    },
    APPROVED: {
      code: 'APPROVED',
      name: 'Đã duyệt',
      labelKey: 'enum.news_status.approved',
      color: '#10B981',
    },
  },

  BOOKING_TYPE: {
    WALK_IN: {
      code: 'WALK_IN',
      name: 'Vãng lai',
      labelKey: 'enum.booking_type.walk_in',
      color: 'sky',
    },
    FIXED: {
      code: 'FIXED',
      name: 'Cố định',
      labelKey: 'enum.booking_type.fixed',
      color: 'indigo',
    },
  },

  SLOT_TYPE: {
    AVAILABLE: {
      code: 'AVAILABLE',
      name: 'Trống',
      labelKey: 'enum.slot_type.available',
      color: 'emerald',
    },
    WALK_IN: {
      code: 'WALK_IN',
      name: 'Vãng lai',
      labelKey: 'enum.slot_type.walk_in',
      color: 'sky',
    },
    FIXED: {
      code: 'FIXED',
      name: 'Cố định',
      labelKey: 'enum.slot_type.fixed',
      color: 'indigo',
    },
    EVENT: {
      code: 'EVENT',
      name: 'Sự kiện',
      labelKey: 'enum.slot_type.event',
      color: 'violet',
    },
    SOCIAL: {
      code: 'SOCIAL',
      name: 'Social play',
      labelKey: 'enum.slot_type.social',
      color: 'amber',
    },
    LOCKED: {
      code: 'LOCKED',
      name: 'Khóa / bảo trì',
      labelKey: 'enum.slot_type.locked',
      color: 'slate',
    },
    HOLD: {
      code: 'HOLD',
      name: 'Giữ chỗ (15p)',
      labelKey: 'enum.slot_type.hold',
      color: 'orange',
    },
    NO_PRICE: {
      code: 'NO_PRICE',
      name: 'Chưa có giá',
      labelKey: 'enum.slot_type.no_price',
      color: 'zinc',
    },
    OVER_TIME: {
      code: 'OVER_TIME',
      name: 'Đã qua',
      labelKey: 'enum.slot_type.over_time',
      color: 'gray',
    },
  },

  PAYMENT_METHOD: {
    VIETQR: {
      code: 'VIETQR',
      labelKey: 'enum.payment_method.vietqr',
      color: '#3B82F6',
    },
    PAYOO: {
      code: 'PAYOO',
      labelKey: 'enum.payment_method.payoo',
      color: '#F97316',
    },
    CASH: {
      code: 'CASH',
      labelKey: 'enum.payment_method.cash',
      color: '#10B981',
    },
    BANK_TRANSFER: {
      code: 'BANK_TRANSFER',
      labelKey: 'enum.payment_method.bank_transfer',
      color: '#6366F1',
    },
  },

  SALE_CHANNEL: {
    ONLINE: {
      code: 'ONLINE',
      labelKey: 'enum.sale_channel.online',
      color: '#3B82F6',
    },
    RECEPTIONIST: {
      code: 'RECEPTIONIST',
      labelKey: 'enum.sale_channel.receptionist',
      color: '#10B981',
    },
    SALE: {
      code: 'SALE',
      labelKey: 'enum.sale_channel.sale',
      color: '#8B5CF6',
    },
    EVENT_PARTNER_INTERNAL: {
      code: 'EVENT_PARTNER_INTERNAL',
      labelKey: 'enum.sale_channel.event_partner_internal',
      color: '#F59E0B',
    },
  },

  VOUCHER_TYPE: {
    BOOKING: {
      code: 'BOOKING',
      labelKey: 'enum.voucher_type.booking',
      color: '#3B82F6',
    },
    TOURNAMENT: {
      code: 'TOURNAMENT',
      labelKey: 'enum.voucher_type.tournament',
      color: '#8B5CF6',
    },
  },

  DISCOUNT_TYPE: {
    PERCENT: {
      code: 'PERCENT',
      labelKey: 'enum.discount_type.percent',
      color: '#3B82F6',
    },
    FIXED: {
      code: 'FIXED',
      labelKey: 'enum.discount_type.fixed',
      color: '#10B981',
    },
  },

  APPLICABLE_TYPE: {
    FIXED: {
      code: 'FIXED',
      labelKey: 'enum.applicable_type.fixed',
      color: '#6366F1',
    },
    WALKIN: {
      code: 'WALKIN',
      labelKey: 'enum.applicable_type.walkin',
      color: '#0EA5E9',
    },
  },

  TOURNAMENT_STATUS: {
    DRAFT: {
      code: 'DRAFT',
      labelKey: 'enum.tournament_status.draft',
      color: '#6B7280',
    },
    OPEN: {
      code: 'OPEN',
      labelKey: 'enum.tournament_status.open',
      color: '#10B981',
    },
    ONGOING: {
      code: 'ONGOING',
      labelKey: 'enum.tournament_status.ongoing',
      color: '#3B82F6',
    },
    FINISHED: {
      code: 'FINISHED',
      labelKey: 'enum.tournament_status.finished',
      color: '#8B5CF6',
    },
    CANCELED: {
      code: 'CANCELED',
      labelKey: 'enum.tournament_status.canceled',
      color: '#EF4444',
    },
  },

  SETTING_TAB: {
    GENERAL: {
      code: 'GENERAL',
      labelKey: 'enum.setting_tab.general',
      color: '#6B7280',
    },
    PAYMENT: {
      code: 'PAYMENT',
      labelKey: 'enum.setting_tab.payment',
      color: '#10B981',
    },
    BOOKING: {
      code: 'BOOKING',
      labelKey: 'enum.setting_tab.booking',
      color: '#3B82F6',
    },
    NOTIFICATION: {
      code: 'NOTIFICATION',
      labelKey: 'enum.setting_tab.notification',
      color: '#F59E0B',
    },
  },

  FIELD_TYPE: {
    TEXT: {
      code: 'TEXT',
      labelKey: 'enum.field_type.text',
      color: '#6B7280',
    },
    NUMBER: {
      code: 'NUMBER',
      labelKey: 'enum.field_type.number',
      color: '#3B82F6',
    },
    BOOLEAN: {
      code: 'BOOLEAN',
      labelKey: 'enum.field_type.boolean',
      color: '#8B5CF6',
    },
    JSON: {
      code: 'JSON',
      labelKey: 'enum.field_type.json',
      color: '#F59E0B',
    },
  },

  FILE_ENTITY_TYPE: {
    CLUSTER: {
      code: 'CLUSTER',
      labelKey: 'enum.file_entity_type.cluster',
      color: '#3B82F6',
    },
    ZONE: {
      code: 'ZONE',
      labelKey: 'enum.file_entity_type.zone',
      color: '#10B981',
    },
    COURT: {
      code: 'COURT',
      labelKey: 'enum.file_entity_type.court',
      color: '#8B5CF6',
    },
    NEWS: {
      code: 'NEWS',
      labelKey: 'enum.file_entity_type.news',
      color: '#F59E0B',
    },
    BANNER: {
      code: 'BANNER',
      labelKey: 'enum.file_entity_type.banner',
      color: '#F97316',
    },
    TESTIMONIAL: {
      code: 'TESTIMONIAL',
      labelKey: 'enum.file_entity_type.testimonial',
      color: '#EC4899',
    },
  },

  FILE_TYPE: {
    GALLERY: {
      code: 'GALLERY',
      labelKey: 'enum.file_type.gallery',
      color: '#3B82F6',
    },
    DIAGRAM: {
      code: 'DIAGRAM',
      labelKey: 'enum.file_type.diagram',
      color: '#8B5CF6',
    },
    LAYOUT: {
      code: 'LAYOUT',
      labelKey: 'enum.file_type.layout',
      color: '#10B981',
    },
    CONTENT_IMAGE: {
      code: 'CONTENT_IMAGE',
      labelKey: 'enum.file_type.content_image',
      color: '#F59E0B',
    },
    SPONSOR_LOGO: {
      code: 'SPONSOR_LOGO',
      labelKey: 'enum.file_type.sponsor_logo',
      color: '#6366F1',
    },
    POSTER: {
      code: 'POSTER',
      labelKey: 'enum.file_type.poster',
      color: '#F97316',
    },
    OTHER: {
      code: 'OTHER',
      labelKey: 'enum.file_type.other',
      color: '#6B7280',
    },
  },

  CUSTOMER_ORIGIN: {
    REGISTER: {
      code: 'REGISTER',
      labelKey: 'enum.customer_origin.register',
      color: '#3B82F6',
    },
    GOOGLE: {
      code: 'GOOGLE',
      labelKey: 'enum.customer_origin.google',
      color: '#EF4444',
    },
    APPLE: {
      code: 'APPLE',
      labelKey: 'enum.customer_origin.apple',
      color: '#6B7280',
    },
    NORMAL: {
      code: 'NORMAL',
      labelKey: 'enum.customer_origin.normal',
      color: '#10B981',
    },
  },

  PRICE_LIST_STATUS: {
    FRESHLY_CREATED: {
      code: 'FRESHLY_CREATED',
      name: 'Mới tạo',
      labelKey: 'priceListStatus.freshlyCreated',
      color: '#6B7280',
    },
    WAITING_FOR_APPROVAL: {
      code: 'WAITING_FOR_APPROVAL',
      name: 'Chờ duyệt',
      labelKey: 'priceListStatus.waitingForApproval',
      color: '#F59E0B',
    },
    APPROVED: {
      code: 'APPROVED',
      name: 'Đã duyệt',
      labelKey: 'priceListStatus.approved',
      color: '#10B981',
    },
    REJECTED: {
      code: 'REJECTED',
      name: 'Từ chối',
      labelKey: 'priceListStatus.rejected',
      color: '#EF4444',
    },
  },

  PAYMENT_STATUS: {
    WAITING_FOR_PAYMENT: {
      code: 'new',
      name: 'Chờ thanh toán',
      labelKey: 'enum.payment_status.waiting_for_payment',
      color: '#F59E0B',
    },
    SUCCESS: {
      code: 'success',
      name: 'Thành công',
      labelKey: 'enum.payment_status.success',
      color: '#10B981',
    },
    FAILED: {
      code: 'failed',
      name: 'Thất bại',
      labelKey: 'enum.payment_status.failed',
      color: '#EF4444',
    },
    EXPIRED: {
      code: 'expired',
      name: 'Hết hạn',
      labelKey: 'enum.payment_status.expired',
      color: '#6B7280',
    },
    PARTIAL_PAID: {
      code: 'partial_paid',
      name: 'Thanh toán một phần',
      labelKey: 'enum.payment_status.partial_paid',
      color: '#3B82F6',
    },
    REFUND: {
      code: 'refund',
      name: 'Đã hoàn tiền',
      labelKey: 'enum.payment_status.refund',
      color: '#8B5CF6',
    },
  },

  BOOKING_STATUS: {
    PROCESSING: {
      code: 'processing',
      name: 'Đang xử lý',
      labelKey: 'enum.booking_status.processing',
      color: '#F59E0B',
    },
    APPROVED: {
      code: 'approved',
      name: 'Đã duyệt',
      labelKey: 'enum.booking_status.approved',
      color: '#3B82F6',
    },
    SUCCESS: {
      code: 'success',
      name: 'Thành công',
      labelKey: 'enum.booking_status.success',
      color: '#10B981',
    },
    CANCELLED: {
      code: 'canceled',
      name: 'Đã huỷ',
      labelKey: 'enum.booking_status.cancelled',
      color: '#EF4444',
    },
    REJECT: {
      code: 'reject',
      name: 'Từ chối',
      labelKey: 'enum.booking_status.reject',
      color: '#EF4444',
    },
    EXPIRED: {
      code: 'expired',
      name: 'Hết hạn',
      labelKey: 'enum.booking_status.expired',
      color: '#6B7280',
    },
    REFUND: {
      code: 'refund',
      name: 'Đã hoàn tiền',
      labelKey: 'enum.booking_status.refund',
      color: '#8B5CF6',
    },
  },

  WALKIN_BOOKING_STATUS: {
    PROCESSING: {
      code: 'processing',
      name: 'Đang xử lý',
      labelKey: 'enum.walkin_booking_status.processing',
      color: '#F59E0B',
    },
    APPROVED: {
      code: 'approved',
      name: 'Đã duyệt',
      labelKey: 'enum.walkin_booking_status.approved',
      color: '#3B82F6',
    },
    SUCCESS: {
      code: 'success',
      name: 'Thành công',
      labelKey: 'enum.walkin_booking_status.success',
      color: '#10B981',
    },
    CANCELLED: {
      code: 'canceled',
      name: 'Đã huỷ',
      labelKey: 'enum.walkin_booking_status.cancelled',
      color: '#EF4444',
    },
    REJECT: {
      code: 'reject',
      name: 'Từ chối',
      labelKey: 'enum.walkin_booking_status.reject',
      color: '#EF4444',
    },
    CHECKED_IN: {
      code: 'checked_in',
      name: 'Đã check-in',
      labelKey: 'enum.walkin_booking_status.checked_in',
      color: '#14B8A6',
    },
    SHARED: {
      code: 'shared',
      name: 'Đã chia sẻ',
      labelKey: 'enum.walkin_booking_status.shared',
      color: '#6366F1',
    },
  },

  VOUCHER_STATUS: {
    ACTIVE: {
      code: 'ACTIVE',
      name: 'Đang hoạt động',
      labelKey: 'enum.voucher_status.active',
      color: '#10B981',
    },
    INACTIVE: {
      code: 'INACTIVE',
      name: 'Ngưng hoạt động',
      labelKey: 'enum.voucher_status.inactive',
      color: '#6B7280',
    },
  },

  METHOD_SEND_OTP: {
    ZALO: {
      code: 'ZALO',
      name: 'Zalo',
      labelKey: 'enum.method_send_otp.zalo',
      color: '#3B82F6',
    },
    EMAIL: {
      code: 'EMAIL',
      name: 'Email',
      labelKey: 'enum.method_send_otp.email',
      color: '#10B981',
    },
  },
} as const;

export type GridSlotType = (typeof BaseEnum.SLOT_TYPE)[keyof typeof BaseEnum.SLOT_TYPE]['code'];
export type BookingTypeCode =
  (typeof BaseEnum.BOOKING_TYPE)[keyof typeof BaseEnum.BOOKING_TYPE]['code'];
