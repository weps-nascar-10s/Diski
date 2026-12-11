import { describe, expect, it } from 'vitest';
import { emptyDisk } from './build';
import { deriveSets } from './account';

function disksWith(sets: (string | null)[]): ReturnType<typeof emptyDisk>[] {
  return sets.map((s, i) => {
    const d = emptyDisk(i + 1);
    d.setId = s;
    return d;
  });
}

describe('deriveSets', () => {
  it('4개 동일 세트는 4세트, 나머지 2개는 2세트로 잡는다', () => {
    const disks = disksWith(['A', 'A', 'A', 'A', 'B', 'B']);
    const r = deriveSets(disks);
    expect(r.set4Id).toBe('A');
    expect(r.set2Ids).toEqual(['B']);
  });

  it('2+2+2 조합에서 2세트를 모두 잡는다', () => {
    const disks = disksWith(['A', 'A', 'B', 'B', 'C', 'C']);
    const r = deriveSets(disks);
    expect(r.set4Id).toBeNull();
    expect(r.set2Ids).toEqual(['A', 'B', 'C']);
  });

  it('4세트와 2세트가 겹치지 않도록 4세트를 우선한다', () => {
    const disks = disksWith(['A', 'A', 'A', 'A', 'A', 'A']);
    const r = deriveSets(disks);
    expect(r.set4Id).toBe('A');
    expect(r.set2Ids).toEqual([]);
  });
});