import { extractUrls, withTrackedLinks } from './tracked-links';

it('thay đường dẫn theo thứ tự và giữ dấu câu', () => {
  const body = 'Xem https://a.vn/x?y=1, hoặc (https://b.vn/z).';
  expect(extractUrls(body)).toEqual(['https://a.vn/x?y=1', 'https://b.vn/z']);
  expect(withTrackedLinks(body, 'https://crm.vn', 'id1')).toBe(
    'Xem https://crm.vn/api/public/t/id1/0, hoặc (https://crm.vn/api/public/t/id1/1).',
  );
});

it('chưa cấu hình địa chỉ công khai thì giữ nguyên', () => {
  expect(withTrackedLinks('https://a.vn', '', 'id')).toBe('https://a.vn');
});
