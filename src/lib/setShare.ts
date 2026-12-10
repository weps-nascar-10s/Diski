/**
 * 세트 추천(캐릭터별 디스크 세트) 공유 포맷.
 *
 * - 여러 캐릭터의 세트 추천을 한 코드로 묶어 내보내고 불러올 수 있다.
 * - 프리셋 전체(기초 수치·가중치)를 옮기는 diski.net/preset 코드도 세트 추천으로 읽어들일 수 있다.
 */
import { PRESET_FORMAT } from './share';
import type { DiscSet, Preset } from './types';

export const SET_SHARE_FORMAT = 'diski.net/sets';

export interface SetShareRecommendation {
  character: string;
  /** 세트 이름 목록(4세트/2세트 순서를 유지) */
  sets: string[];
  note: string;
}

export interface SetSharePayload {
  format: string;
  version: number;
  exportedAt: string;
  recommendations: SetShareRecommendation[];
  sets: { name: string; tags: string[]; note: string }[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function buildSetSharePayload(presets: Preset[], sets: DiscSet[]): string {
  const used = new Map<string, DiscSet>();
  const recommendations: SetShareRecommendation[] = presets.map((p) => {
    const names: string[] = [];
    for (const id of p.setIds) {
      const s = sets.find((x) => x.id === id);
      if (s) {
        names.push(s.name);
        used.set(s.name, s);
      }
    }
    return { character: p.name, sets: names, note: p.notes ?? '' };
  });
  const payload: SetSharePayload = {
    format: SET_SHARE_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    recommendations,
    sets: Array.from(used.values()).map((s) => ({ name: s.name, tags: [...s.tags], note: s.note })),
  };
  return JSON.stringify(payload, null, 2);
}

export interface ParsedSetShare {
  ok: boolean;
  recommendations: SetShareRecommendation[];
  sets: { name: string; tags: string[]; note: string }[];
  warnings: string[];
  error?: string;
}

export function parseSetSharePayload(text: string): ParsedSetShare {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, recommendations: [], sets: [], warnings: [], error: `JSON 문법 오류: ${(e as Error).message}` };
  }
  if (!isObj(parsed)) return { ok: false, recommendations: [], sets: [], warnings: [], error: 'JSON 최상위가 객체가 아닙니다.' };

  const warnings: string[] = [];
  const sets: { name: string; tags: string[]; note: string }[] = [];
  const recommendations: SetShareRecommendation[] = [];

  const readSets = (raw: unknown) => {
    if (!Array.isArray(raw)) return;
    for (const s of raw) {
      if (!isObj(s) || typeof s.name !== 'string' || !s.name.trim()) continue;
      sets.push({
        name: s.name.trim(),
        tags: Array.isArray(s.tags) ? s.tags.filter((t): t is string => typeof t === 'string') : [],
        note: typeof s.note === 'string' ? s.note : '',
      });
    }
  };

  if (parsed.format === SET_SHARE_FORMAT) {
    const version = typeof parsed.version === 'number' ? parsed.version : 0;
    if (version > 1) return { ok: false, recommendations: [], sets: [], warnings: [], error: `지원하지 않는 버전 ${version} 입니다.` };
    readSets(parsed.sets);
    const rawRecs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
    for (const [i, r] of rawRecs.entries()) {
      if (!isObj(r) || typeof r.character !== 'string' || !r.character.trim()) {
        warnings.push(`추천 ${i + 1}: 캐릭터 이름이 없어 건너뛰었습니다.`);
        continue;
      }
      const list = Array.isArray(r.sets) ? r.sets.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
      if (list.length === 0) warnings.push(`${r.character.trim()}: 세트가 비어 있습니다.`);
      recommendations.push({
        character: r.character.trim(),
        sets: list.map((x) => x.trim()),
        note: typeof r.note === 'string' ? r.note : '',
      });
    }
  } else if (parsed.format === PRESET_FORMAT) {
    // 프리셋 코드도 세트 추천으로 읽을 수 있게 변환한다.
    readSets(parsed.sets);
    const rawPresets = Array.isArray(parsed.presets) ? parsed.presets : [];
    const setNames = new Map<string, string>();
    for (const s of sets) setNames.set(s.name, s.name);
    for (const p of rawPresets) {
      if (!isObj(p) || typeof p.name !== 'string' || !p.name.trim()) continue;
      const ids = Array.isArray(p.setIds) ? p.setIds.filter((x): x is string => typeof x === 'string') : [];
      const names = ids
        .map((id) => {
          const raw = Array.isArray(parsed.sets) ? parsed.sets.find((s) => isObj(s) && s.id === id) : undefined;
          return isObj(raw) && typeof raw.name === 'string' ? raw.name.trim() : null;
        })
        .filter((x): x is string => !!x);
      recommendations.push({ character: p.name.trim(), sets: names, note: typeof p.notes === 'string' ? p.notes : '' });
    }
    warnings.push('프리셋 코드를 세트 추천으로 변환했습니다(기초 수치·가중치는 가져오지 않음).');
  } else {
    return {
      ok: false,
      recommendations: [],
      sets: [],
      warnings: [],
      error: '지원하지 않는 형식입니다(diski.net/sets 또는 diski.net/preset 필요).',
    };
  }

  if (recommendations.length === 0) {
    return { ok: false, recommendations: [], sets, warnings, error: '가져올 수 있는 세트 추천이 없습니다.' };
  }

  const known = new Set(sets.map((s) => s.name));
  const seenCharacters = new Set<string>();
  for (const r of recommendations) {
    if (seenCharacters.has(r.character)) warnings.push(`${r.character}: 같은 이름의 추천이 여러 개 있습니다.`);
    seenCharacters.add(r.character);
    for (const name of r.sets) {
      if (!known.has(name)) warnings.push(`${r.character}: '${name}' 세트 정보(태그)가 코드에 없어 이름만으로 등록됩니다.`);
    }
  }
  return { ok: true, recommendations, sets, warnings };
}
