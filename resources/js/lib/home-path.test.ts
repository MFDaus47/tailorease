import { expect, test } from 'vitest';
import { homePath } from './home-path';

test('the logo leads each person to their own main page', () => {
    expect(homePath('tailor')).toBe('/tailor/dashboard');
    expect(homePath('customer')).toBe('/dashboard');
    expect(homePath(null)).toBe('/');
    expect(homePath()).toBe('/');
});
