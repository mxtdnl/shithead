import { afterEach, describe, expect, it } from 'vitest';
import { cleanName, NAME_KEY, storedName, storeName } from './name';

afterEach(() => localStorage.clear());

describe('cleanName', () => {
  it('trims and collapses whitespace', () => {
    expect(cleanName('  Old   Tom  ')).toBe('Old Tom');
  });

  it('accepts 1–20 characters', () => {
    expect(cleanName('A')).toBe('A');
    expect(cleanName('x'.repeat(20))).toBe('x'.repeat(20));
  });

  it('refuses empty and over-long names', () => {
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('x'.repeat(21))).toBeNull();
  });
});

describe('stored name', () => {
  it('round-trips through localStorage', () => {
    expect(storedName()).toBe('');
    storeName('Mabel');
    expect(localStorage.getItem(NAME_KEY)).toBe('Mabel');
    expect(storedName()).toBe('Mabel');
  });
});
