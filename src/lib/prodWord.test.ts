import { describe, expect, it } from 'vitest';
import { prodWord } from './translations';

describe('prodWord — Serbian count form of "produkcija"', () => {
  it.each([[1, 'produkcija'], [2, 'produkcije'], [4, 'produkcije'], [5, 'produkcija'], [8, 'produkcija'],
    [12, 'produkcija'], [14, 'produkcija'], [21, 'produkcija'], [22, 'produkcije'], [32, 'produkcije']])('%i → %s', (n, w) => {
    expect(prodWord(n)).toBe(w);
  });
});
