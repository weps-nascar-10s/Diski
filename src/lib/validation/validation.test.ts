import { describe, expect, it } from 'vitest';
import { makeDisk } from '../defs';
import { validateStatValue, validateRecognizedDisk } from './index';
import { recognizeText } from '../recognition';

describe('strict stat validation', () => {
  it('accepts an actual possible value', () => {
    expect(validateStatValue('critRate', 2.4, true).status).toBe('VALID');
    expect(validateStatValue('penFlat', 9, false).status).toBe('VALID');
  });

  it('rejects a non-existent value', () => {
    expect(validateStatValue('critRate', 2.3, true).status).toBe('INVALID');
  });

  it('rejects a wrong unit', () => {
    expect(validateStatValue('critRate', 2.4, false).status).toBe('INVALID');
  });

  it('marks an unknown stat as UNKNOWN', () => {
    expect(validateStatValue('notAStat', 1, null).status).toBe('UNKNOWN');
  });

  it('marks a recognized disk invalid when a substat value is impossible', () => {
    const fallback = makeDisk(null);
    fallback.slot = 4;
    fallback.mainStat = 'critDmg';
    const rec = recognizeText('4번\n+15\n치명타 확률 2.5%\n공격력 19\n관통 9\n방어력 23', {
      source: 'screen',
      fallbackDisk: fallback,
      layoutScore: 0.7,
      layoutDetected: true,
    });
    expect(validateRecognizedDisk(rec).status).toBe('INVALID');
  });
});
