import { writeScopeTarget } from './write-scope.helper';

const ID = '0b0b0b0b-1111-4222-8333-444444444444';

describe('writeScopeTarget', () => {
  it('bắt các lệnh ghi vào hồ sơ có người phụ trách', () => {
    for (const [m, p] of [
      ['PUT', `customers/${ID}`],
      ['PUT', `customers/activate/${ID}`],
      ['put', `customers/${ID}/owner?x=1`],
      ['DELETE', `leads/${ID}`],
      ['PUT', `Sales-Orders/${ID.toUpperCase()}/confirm/`],
      ['POST', `quotations/${ID}/revise`],
      ['PUT', `customers/%30${ID.slice(1)}`],
    ])
      expect(writeScopeTarget(m, `/api/admin/${p}`)?.id).toBe(ID);
  });
  it('người liên hệ đi theo khách', () => {
    expect(writeScopeTarget('PUT', `/api/admin/customers/contacts/${ID}`)?.sql).toContain(
      'contacts',
    );
  });
  it('bỏ qua lệnh đọc, tạo mới, phân trang và nhận cơ hội từ bể chung', () => {
    expect(writeScopeTarget('GET', `/api/admin/customers/${ID}`)).toBeNull();
    expect(writeScopeTarget('POST', `/api/admin/customers`)).toBeNull();
    expect(writeScopeTarget('POST', `/api/admin/customers/pagination`)).toBeNull();
    expect(writeScopeTarget('POST', `/api/admin/opportunities/${ID}/claim`)).toBeNull();
    expect(writeScopeTarget('PUT', `/api/admin/customer-merges/${ID}/decide`)).toBeNull();
  });
});
