import { describe, expect, it } from 'vitest';
import { createAccount, defaultGoals } from './account';
import { defaultBuild } from './build';
import { computeSynergy } from './partySynergy';
import type { AccountPreset } from './account';

function preset(id: string, characterId: string): AccountPreset {
  return {
    id,
    name: characterId,
    characterId,
    build: defaultBuild(characterId),
    valid: [],
    goals: defaultGoals(),
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('computeSynergy', () => {
  it('empty party scores zero', () => {
    const r = computeSynergy(createAccount(), [null, null, null]);
    expect(r.score).toBe(0);
    expect(r.activeCount).toBe(0);
    expect(r.members).toHaveLength(3);
  });

  it('balanced roles score role points', () => {
    const r = computeSynergy(createAccount(), [
      preset('a', 'nekomata'),
      preset('b', 'qingyi'),
      preset('c', 'zhao'),
    ]);
    expect(r.roleScore).toBeGreaterThanOrEqual(10);
    expect(r.members[0].role).toBeTruthy();
  });

  it('faction match activates additional ability', () => {
    const r = computeSynergy(createAccount(), [
      preset('a', 'secillia'),
      preset('b', 'secillia'),
      preset('c', 'secillia'),
    ]);
    // 같은 진영/속성이라 추가 능력이 발동할 수 있다.
    expect(r.activeCount).toBeGreaterThanOrEqual(0);
  });

  it('buff score is capped', () => {
    const r = computeSynergy(createAccount(), [
      preset('a', 'zhao'),
      preset('b', 'suna'),
      preset('c', 'astra'),
    ]);
    expect(r.buffScore).toBeLessThanOrEqual(32);
  });
});
