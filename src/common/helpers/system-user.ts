import type { UserDto } from '~/dto';

/** Người thao tác khi hệ thống tự làm (lịch chạy, biểu mẫu web, tổng đài). */
export const SYSTEM_USER: UserDto = {
  id: '00000000-0000-0000-0000-000000000000',
  username: 'system',
  code: 'HE_THONG',
  name: 'Hệ thống',
};
