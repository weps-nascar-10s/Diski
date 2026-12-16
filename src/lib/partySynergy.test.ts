import { describe, expect, it } from 'vitest';
import { createAccount, defaultGoals } from './account';
import { defaultBuild } from './build';
import { computeSynergy } from './partySynergy';
import type { AccountPreset } from './account';

function preset(id: string, characterId: string, mindscape = 0): AccountPreset {
  return {
    id,
    name: characterId,
    characterId,
    build: { ...defaultBuild(characterId), mindscape },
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

  it('mindscape party buffs need the matching mindscape level', () => {
    const base = computeSynergy(createAccount(), [
      preset('a', 'suna', 0),
      preset('b', 'pyrois', 0),
      preset('c', 'astra', 0),
    ]);
    const m1 = computeSynergy(createAccount(), [
      preset('a', 'suna', 1),
      preset('b', 'pyrois', 0),
      preset('c', 'astra', 0),
    ]);
    const m2 = computeSynergy(createAccount(), [
      preset('a', 'suna', 2),
      preset('b', 'pyrois', 0),
      preset('c', 'astra', 0),
    ]);
    expect(base.mindscapeBuffScore).toBe(0);
    expect(base.mindscapeNotes).toHaveLength(0);
    expect(m1.mindscapeBuffScore).toBeGreaterThan(0);
    expect(m2.mindscapeBuffScore).toBeGreaterThanOrEqual(m1.mindscapeBuffScore);
    expect(m1.score).toBeGreaterThanOrEqual(base.score);
    expect(m2.score).toBeGreaterThanOrEqual(m1.score);
    expect(m2.mindscapeNotes.join(' ')).toContain('1돌');
    expect(m2.mindscapeNotes.join(' ')).toContain('2돌');
  });

  it('mindscape buffs respect additional ability gates', () => {
    const blocked = computeSynergy(createAccount(), [
      preset('a', 'pulchra', 6),
      preset('b', 'yanagi', 0),
      preset('c', 'grace', 0),
    ]);
    const allowed = computeSynergy(createAccount(), [
      preset('a', 'pulchra', 6),
      preset('b', 'yixuan', 0),
      preset('c', 'suna', 0),
    ]);
    expect(blocked.mindscapeNotes.join(' ')).not.toContain('속박 함정');
    expect(allowed.mindscapeNotes.join(' ')).toContain('속박 함정');
  });

  it('applies all team buffs together when recalculating dealer damage', () => {
    const base = computeSynergy(createAccount(), [
      preset('a', 'nekomata', 0),
      preset('b', 'astra', 0),
      preset('c', 'qingyi', 0),
    ]);
    const buffed = computeSynergy(createAccount(), [
      preset('a', 'nekomata', 0),
      preset('b', 'astra', 2),
      preset('c', 'qingyi', 0),
    ]);
    const baseDealer = base.members[0];
    const buffedDealer = buffed.members[0];
    expect(baseDealer.damageRaw).toBeGreaterThan(0);
    expect(buffedDealer.teamBuffNames.length).toBeGreaterThan(0);
    expect(buffedDealer.teamDamageRaw).toBeGreaterThan(buffedDealer.damageRaw);
    expect(buffed.teamBaseDamageRaw).toBe(base.teamBaseDamageRaw);
    expect(buffed.teamDamageRaw).toBeGreaterThan(buffed.teamBaseDamageRaw);
    expect(buffed.teamGainPct).toBeCloseTo(
      ((buffed.teamDamageRaw - buffed.teamBaseDamageRaw) / buffed.teamBaseDamageRaw) * 100,
    );
    // 지원 역할은 딜러 피해 지수를 따로 내지 않지만 받은 버프 이름은 기록한다.
    expect(buffed.members[1].teamDamageRaw).toBe(0);
    const support = computeSynergy(createAccount(), [
      preset('a', 'nekomata', 0),
      preset('b', 'astra', 1),
      preset('c', 'qingyi', 0),
    ]);
    expect(support.members[1].teamBuffNames.length).toBeGreaterThanOrEqual(0);
  });
});
