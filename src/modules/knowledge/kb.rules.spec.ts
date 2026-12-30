import { asPlainMessage, renderArticle, slugify } from './kb.rules';

it('tạo địa chỉ từ tiêu đề', () => {
  expect(slugify('Đổi trả hàng: trong 7 ngày?')).toBe('doi-tra-hang-trong-7-ngay');
});
it('dựng bài, thoát mã lạ', () => {
  const h = renderArticle(
    '## Cách đổi\nMang **hóa đơn**\nvà hàng\n- <script>x</script>\n- Xem https://a.vn/x?a=1&b=2.',
  );
  expect(h).toContain('<h2>Cách đổi</h2>');
  expect(h).toContain('<p>Mang <strong>hóa đơn</strong><br>và hàng</p>');
  expect(h).toContain('<li>&lt;script&gt;');
  expect(h).toContain('href="https://a.vn/x?a=1&amp;b=2"');
  expect(h).toMatch(/<\/a>\.<\/li>/);
  expect(renderArticle('https://a.vn/"onmouseover="x')).not.toContain('"onmouseover');
});
it('câu mẫu bỏ ký hiệu', () => {
  expect(asPlainMessage('## A\n**b** c')).toBe('A\nb c');
});
