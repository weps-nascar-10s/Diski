import { SLOT_MAIN_STATS, SUBSTATS, substatLabel } from './defs';
import type { MainStatId, SubstatId } from './types';

export interface ParsedRow {
  raw: string;
  statId: SubstatId | MainStatId | null;
  value: number | null;
  isPercent: boolean | null;
  confidence: number;
  needsReview: boolean;
  reason: string;
  alternatives: { statId: SubstatId | MainStatId; value: number; label: string; confidence: number }[];
}

export interface ParseResult {
  rows: ParsedRow[];
  mainCandidate: ParsedRow | null;
  warnings: string[];
}

const norm = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[·:：\-_]/g, '')
    .toLowerCase();

const PERCENT_ONLY: SubstatId[] = ['critRate', 'critDmg', 'atkPct', 'hpPct', 'defPct'];
const FLAT_ONLY: SubstatId[] = ['atkFlat', 'hpFlat', 'defFlat', 'anomalyMastery', 'penFlat'];

const MAIN_ALIASES: { keys: string[]; id: MainStatId }[] = [
  { keys: ['물리속성피해보너스', '물리피해', '물리속성'], id: 'dmgPhysical' },
  { keys: ['불속성피해보너스', '화염피해', '불속성'], id: 'dmgFire' },
  { keys: ['얼음속성피해보너스', '냉기피해', '얼음속성'], id: 'dmgIce' },
  { keys: ['전기속성피해보너스', '번개피해', '전기속성'], id: 'dmgElectric' },
  { keys: ['에테르속성피해보너스', '에테르피해', '에테르속성'], id: 'dmgEther' },
  { keys: ['바람속성피해보너스', '바람피해', '바람속성'], id: 'dmgWind' },
  { keys: ['관통률'], id: 'penRate' },
  { keys: ['충격력'], id: 'impactPct' },
  { keys: ['이상장악력'], id: 'anomalyProficiencyPct' },
  { keys: ['에너지자동회복', '에너지회복'], id: 'energyRegenPct' },
];

interface NameMatch {
  id: SubstatId | MainStatId;
  score: number;
  percentHint: boolean | null;
}

export function matchName(line: string): NameMatch | null {
  const n = norm(line);
  if (!n) return null;
  if (n.includes('관통률')) return { id: 'penRate', score: 1, percentHint: true };
  if (n.includes('치명') && (n.includes('확률') || n.includes('율'))) return { id: 'critRate', score: 1, percentHint: true };
  if (n.includes('치명') && (n.includes('피해') || n.includes('데미지'))) return { id: 'critDmg', score: 1, percentHint: true };
  if (n.includes('이상') && n.includes('마스터리')) return { id: 'anomalyMastery', score: 1, percentHint: false };
  if (n.includes('이상') && n.includes('장악력')) return { id: 'anomalyProficiencyPct', score: 1, percentHint: true };
  if (n.includes('충격력')) return { id: 'impactPct', score: 1, percentHint: true };
  if (n.includes('에너지')) return { id: 'energyRegenPct', score: 1, percentHint: true };
  if (n.includes('관통')) return { id: 'penFlat', score: 1, percentHint: false };

  if (n.includes('공격력')) {
    if (n.includes('%')) return { id: 'atkPct', score: 1, percentHint: true };
    return { id: 'atkFlat', score: 1, percentHint: null };
  }
  if (n.includes('hp') || n.includes('체력')) {
    if (n.includes('%')) return { id: 'hpPct', score: 1, percentHint: true };
    return { id: 'hpFlat', score: 1, percentHint: null };
  }
  if (n.includes('방어력')) {
    if (n.includes('%')) return { id: 'defPct', score: 1, percentHint: true };
    return { id: 'defFlat', score: 1, percentHint: null };
  }

  for (const m of MAIN_ALIASES) {
    if (m.keys.some((k) => n.includes(norm(k)))) return { id: m.id, score: 0.95, percentHint: null };
  }

  // 부분 일치(OCR 오차) — 앞 2글자 이상 겹치면 후보
  for (const s of SUBSTATS) {
    const label = norm(substatLabel(s.id));
    if (label.length >= 2 && n.includes(label.slice(0, 2))) {
      return { id: s.id, score: 0.6, percentHint: null };
    }
  }
  return null;
}

const labelOf = (id: SubstatId | MainStatId): string =>
  SUBSTATS.find((s) => s.id === id)?.label ?? String(id);

function resolveType(
  id: SubstatId | MainStatId,
  value: number,
  hasPercent: boolean,
  namePercent: boolean | null,
): { ok: boolean; needsReview: boolean; reason: string } {
  const sub = SUBSTATS.find((s) => s.id === id);
  if (!sub) return { ok: true, needsReview: false, reason: '주옵션 후보' };
  if (PERCENT_ONLY.includes(sub.id)) {
    if (!hasPercent && namePercent !== true) {
      return { ok: true, needsReview: true, reason: '단위(%) 미검출 — 수치를 확인하세요' };
    }
    return { ok: true, needsReview: false, reason: 'percent 전용 옵션' };
  }
  if (FLAT_ONLY.includes(sub.id)) {
    if (hasPercent) return { ok: false, needsReview: true, reason: '정수 옵션에 %가 검출됨' };
    if (value < 5 && !Number.isInteger(value)) {
      return { ok: true, needsReview: true, reason: '정수 옵션인데 소수 값 — 확인 필요' };
    }
    return { ok: true, needsReview: false, reason: 'flat 전용 옵션' };
  }
  return { ok: true, needsReview: false, reason: '' };
}

export function parseOcrText(
  text: string,
  opts: { mainStat?: MainStatId | null; existing?: SubstatId[] } = {},
): ParseResult {
  const warnings: string[] = [];
  const rows: ParsedRow[] = [];
  let mainCandidate: ParsedRow | null = null;
  const existing = new Set(opts.existing ?? []);

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const name = matchName(line);
    const numMatch = line.match(/(\d+(?:[.,]\d+)?)/);
    if (!numMatch) {
      warnings.push(`수치 미인식: "${line.slice(0, 40)}"`);
      continue;
    }
    if (!name) {
      warnings.push(`옵션명 미인식: "${line.slice(0, 40)}"`);
      continue;
    }
    const rawNum = numMatch[1];
    const value = Number(rawNum.replace(',', '.'));
    if (!Number.isFinite(value)) {
      warnings.push(`수치 해석 실패: "${line.slice(0, 40)}"`);
      continue;
    }
    const hasPercent = line.includes('%') || /％/.test(line);
    const isPercent = hasPercent ? true : PERCENT_ONLY.includes(name.id as SubstatId) ? true : false;
    const type = resolveType(name.id, value, hasPercent, name.percentHint);

    const alternatives: ParsedRow['alternatives'] = [];
    if (name.id === 'atkFlat' && hasPercent) {
      alternatives.push({ statId: 'atkPct', value, label: '공격력%', confidence: 0.7 });
    }
    if (name.id === 'hpFlat' && hasPercent) alternatives.push({ statId: 'hpPct', value, label: 'HP%', confidence: 0.7 });
    if (name.id === 'defFlat' && hasPercent) alternatives.push({ statId: 'defPct', value, label: '방어력%', confidence: 0.7 });
    if (name.id === 'penRate') {
      alternatives.push({ statId: 'penFlat', value, label: '관통', confidence: 0.6 });
      if (opts.existing) warnings.push('관통률은 부옵션이 아닙니다 — 주옵션으로만 사용하세요.');
    }

    const numberScore = hasPercent ? 1 : name.percentHint === false ? 1 : 0.85;
    const rangeScore = value > 0 && value <= 1000 ? 1 : 0.5;
    const confidence = Math.min(1, 0.45 * name.score + 0.35 * numberScore + 0.2 * rangeScore);
    const isSub = SUBSTATS.some((s) => s.id === name.id);
    const needsReview =
      !type.ok ||
      type.needsReview ||
      confidence < 0.8 ||
      (name.id === 'penRate' && isSub === false && opts.mainStat != null);

    const row: ParsedRow = {
      raw: line,
      statId: name.id,
      value,
      isPercent,
      confidence: Math.round(confidence * 100) / 100,
      needsReview: needsReview || (name.id === 'penRate' && !!opts.existing),
      reason: type.reason,
      alternatives,
    };

    if (!isSub) {
      const allowed = opts.mainStat ? SLOT_MAIN_STATS[Object.keys(SLOT_MAIN_STATS).length] : null;
      void allowed;
      mainCandidate = row;
      continue;
    }
    const subId = name.id as SubstatId;
    if (existing.has(subId)) {
      warnings.push(`이미 입력된 옵션과 중복: ${substatLabel(subId)} — 무시됨`);
      continue;
    }
    if (opts.mainStat && (subId as string) === (opts.mainStat as string)) {
      warnings.push(`주옵션과 같은 옵션: ${substatLabel(subId)} — 무시됨`);
      continue;
    }
    rows.push(row);
    existing.add(subId);
  }

  // 행 단위 중복 제거: 같은 옵션은 신뢰도 높은 행만 유지
  const best = new Map<string, ParsedRow>();
  for (const r of rows) {
    const key = String(r.statId);
    const cur = best.get(key);
    if (!cur || r.confidence > cur.confidence) best.set(key, r);
  }

  return { rows: Array.from(best.values()), mainCandidate, warnings };
}

export const OCR_PROVIDER_NOTE =
  '이미지/카메라 인식은 로컬 OCR 엔진(CDN 로드)이 필요합니다. 엔진이 없거나 실패하면 상태를 표시하고, 텍스트 붙여넣기 분석은 항상 동작합니다.';
