import { coreConfig, lockChange, roleChanges, safeReturnUrl } from './core.rules';

describe('nối Core', () => {
  it('thiếu một trong ba giá trị thì coi như chưa bật', () => {
    const env: any = { CORE_URL: 'http://c/', CORE_CLIENT_ID: 'a', CORE_CLIENT_SECRET: 'b' };
    expect(coreConfig(env)).toMatchObject({ url: 'http://c', internalUrl: 'http://c' });
    expect(coreConfig({ ...env, CORE_INTERNAL_URL: 'http://i/' })!.internalUrl).toBe('http://i');
    for (const k of Object.keys(env)) expect(coreConfig({ ...env, [k]: '' })).toBeNull();
  });
  it('chỉ quay về đường dẫn nội bộ', () => {
    expect(safeReturnUrl('/sales/orders?x=1')).toBe('/sales/orders?x=1');
    for (const v of ['//e.com', '/\\e.com', 'https://e.com', '', null, 'a', '/a\\b', '/\n/e.com'])
      expect(safeReturnUrl(v)).toBe('/');
  });
  it('Core không mở khóa người bị khóa ở CRM', () => {
    expect(lockChange('ACTIVE', { isActive: false, coreLocked: false })).toBeNull();
    expect(lockChange('ACTIVE', { isActive: false, coreLocked: true })).toBe('unlock');
    expect(lockChange('LOCKED', { isActive: true, coreLocked: false })).toBe('lock');
    expect(lockChange('DISABLED', { isActive: false, coreLocked: true })).toBeNull();
  });
  it('chỉ gỡ vai trò do Core gán', () => {
    const cur = [
      { code: 'A', fromCore: false },
      { code: 'B', fromCore: true },
    ];
    expect(roleChanges(null, cur, ['A', 'B'])).toEqual({ add: [], remove: [], unknown: [] });
    expect(roleChanges([], cur, ['A', 'B'])).toMatchObject({ add: [], remove: ['B'] });
    expect(roleChanges(['A', 'C', 'X'], cur, ['A', 'B', 'C'])).toEqual({
      add: ['C'],
      remove: ['B'],
      unknown: ['X'],
    });
  });
});
