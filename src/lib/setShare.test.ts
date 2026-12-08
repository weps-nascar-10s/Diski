import { describe, expect, it } from 'vitest';
import { makePreset } from './defs';
import { buildSetSharePayload, parseSetSharePayload, SET_SHARE_FORMAT } from './setShare';
import { buildPresetPayload } from './share';
import type { DiscSet } from './types';

function setup() {
  const sets: DiscSet[] = [
    { id: 's1', name: '나뭇가지 검의 노래', tags: ['치명'], note: '', createdAt: 1 },
    { id: 's2', name: '극지 메탈', tags: ['공격'], note: '', createdAt: 1 },
    { id: 's3', name: '스윙 재즈', tags: ['에너지'], note: '', createdAt: 1 },
  ];
  const a = makePreset('p1', '호시미 미야비');
  a.setIds = ['s1', 's2'];
  const b = makePreset('p2', '알렉산드리나 세바스티안');
  b.setIds = ['s3'];
  return { sets, a, b };
}

describe('세트 추천 공유', () => {
  it('복수 캐릭터의 세트 추천을 한 코드로 내보내고 그대로 복원한다', () => {
    const { sets, a, b } = setup();
    const text = buildSetSharePayload([a, b], sets);
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(parsed.format).toBe(SET_SHARE_FORMAT);
    expect(parsed.version).toBe(1);
    const res = parseSetSharePayload(text);
    expect(res.ok).toBe(true);
    expect(res.recommendations).toHaveLength(2);
    expect(res.recommendations[0]).toMatchObject({ character: '호시미 미야비', sets: ['나뭇가지 검의 노래', '극지 메탈'] });
    expect(res.recommendations[1].sets).toEqual(['스윙 재즈']);
    expect(res.sets.map((s) => s.name)).toEqual(['나뭇가지 검의 노래', '극지 메탈', '스윙 재즈']);
    expect(res.sets[0].tags).toEqual(['치명']);
  });

  it('프리셋 코드(diski.net/preset)도 세트 추천으로 변환한다', () => {
    const { sets, a } = setup();
    const presetCode = buildPresetPayload([a], sets);
    const res = parseSetSharePayload(presetCode);
    expect(res.ok).toBe(true);
    expect(res.recommendations[0].character).toBe('호시미 미야비');
    expect(res.recommendations[0].sets).toEqual(['나뭇가지 검의 노래', '극지 메탈']);
    expect(res.warnings.join(' ')).toContain('프리셋 코드');
  });

  it('세트 태그 정보가 없는 이름은 경고를 남긴다', () => {
    const text = JSON.stringify({
      format: SET_SHARE_FORMAT,
      version: 1,
      recommendations: [{ character: '테스트', sets: ['없는 세트'], note: '' }],
      sets: [],
    });
    const res = parseSetSharePayload(text);
    expect(res.ok).toBe(true);
    expect(res.warnings.join(' ')).toContain('태그');
  });

  it('형식 오류·빈 추천·상위 버전을 거부한다', () => {
    expect(parseSetSharePayload('{broken').ok).toBe(false);
    expect(parseSetSharePayload('{"format":"other"}').error).toContain('지원하지 않는');
    expect(parseSetSharePayload(JSON.stringify({ format: SET_SHARE_FORMAT, version: 2, recommendations: [] })).ok).toBe(false);
    expect(
      parseSetSharePayload(JSON.stringify({ format: SET_SHARE_FORMAT, version: 1, recommendations: [], sets: [] })).error,
    ).toContain('없습니다');
  });
});
