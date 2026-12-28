import { describe, it, expect } from 'vitest';
import { plainName } from './colorWhispererExport';

describe('plainName', () => {
  it('folds Serbian Latin, Cyrillic and Mac accents', () => {
    expect(plainName('Đorđe ĐAK Šuma čćž.pdf')).toBe('Djordje DJAK Suma ccz.pdf');
    expect(plainName('Ђак ћирилица ЉУБАВ.pdf')).toBe('Djak cirilica LJUBAV.pdf');
    expect(plainName('s\u030cuma.pdf')).toBe('suma.pdf');
    expect(plainName('plain 123.pdf')).toBe('plain 123.pdf');
  });
});
