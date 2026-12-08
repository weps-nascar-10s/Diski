import { MAIN_STAT_LABEL, SUBSTATS, substatLabel } from './defs';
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

/* ------------------------------------------------------------------ */
/* 정규화                                                              */
/* ------------------------------------------------------------------ */

const norm = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[％]/g, '%')
    .replace(/[，]/g, ',')
    .replace(/[．]/g, '.')
    .replace(/[：]/g, ':')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, '')
    .replace(/[·:：\-_/\\|()[\]{}%]/g, '')
    .toLowerCase();

const CONFUSIONS: [RegExp, string][] = [
  [/[0oO](?=[%])/g, '0'],
  [/[ilI](?=\d)/g, '1'],
  [/[ㅣ丨]/g, '1'],
  [/[ㅇ]/g, '0'],
];

const cleanLine = (s: string): string => {
  let out = s.normalize('NFKC');
  for (const [re, rep] of CONFUSIONS) out = out.replace(re, rep);
  return out.replace(/\s+/g, ' ').trim();
};

/* ------------------------------------------------------------------ */
/* 이름 매칭 (정확 + 편집거리 퍼지)                                     */
/* ------------------------------------------------------------------ */

const PERCENT_ONLY: SubstatId[] = ['critRate', 'critDmg', 'atkPct', 'hpPct', 'defPct'];
const FLAT_ONLY: SubstatId[] = ['atkFlat', 'hpFlat', 'defFlat', 'anomalyMastery', 'penFlat'];

/** 인게임 부옵션 1롤 누적 상한(추정) — 소수점 누락 보정과 주옵션 판별에 사용한다. */
const SUBSTAT_MAX: Record<SubstatId, number> = {
  critRate: 12,
  critDmg: 24,
  atkPct: 15,
  atkFlat: 95,
  hpPct: 15,
  hpFlat: 560,
  defPct: 24,
  defFlat: 115,
  anomalyMastery: 45,
  penFlat: 45,
};

interface Alias {
  id: SubstatId | MainStatId;
  keys: string[];
  percentHint: boolean | null;
  isSub: boolean;
}

const SUB_ALIASES: Record<SubstatId, string[]> = {
  critRate: ['치명타확률', '치확', '크리확률', '치명확률', 'critrate', 'crit'],
  critDmg: ['치명타피해', '치피', '크리피해', '치명피해', 'critdmg', 'critdamage'],
  atkPct: ['공격력%', '공격력퍼센트', '공퍼', '공%', 'atk%'],
  atkFlat: ['공격력', '공격', 'atk'],
  hpPct: ['hp%', '체력%', '생명력%', 'hp퍼센트'],
  hpFlat: ['hp', '체력', '생명력'],
  defPct: ['방어력%', '방퍼', '방%', 'def%'],
  defFlat: ['방어력', '방어', 'def'],
  anomalyMastery: ['이상장악력', '장악력', '이상장악', '이상마스터리', '마스터리', 'anomalyproficiency', 'proficiency'],
  penFlat: ['관통', '관통수치', 'pen', 'penetration'],
};

const MAIN_ALIASES: { id: MainStatId; keys: string[]; percentHint?: boolean }[] = [
  { id: 'penRate', keys: ['관통률', '관통율', 'penrate', 'penratio'], percentHint: true },
  { id: 'impactPct', keys: ['충격력', '충격력%', 'impact'], percentHint: true },
  // 구버전 OCR은 '이상 마스터리'를 부옵션으로 읽었다. %가 붙으면 주옵션, 없으면 부옵션으로
  // 분류해 기존 붙여넣기/스크린샷 데이터와 새 주옵션 입력을 모두 지원한다.
  { id: 'anomalyProficiencyPct', keys: ['이상마스터리', '이상마스터리%', '마스터리', '이상장악력', '장악력', 'anomalymastery'], percentHint: true },
  { id: 'energyRegenPct', keys: ['에너지자동회복', '에너지회복', '에너지', 'energyregen'] },
  { id: 'dmgPhysical', keys: ['물리속성피해보너스', '물리피해', '물리속성', '물리'] },
  { id: 'dmgFire', keys: ['불속성피해보너스', '화염피해', '불속성', '불'] },
  { id: 'dmgIce', keys: ['얼음속성피해보너스', '냉기피해', '얼음속성', '얼음'] },
  { id: 'dmgElectric', keys: ['전기속성피해보너스', '번개피해', '전기속성', '전기'] },
  { id: 'dmgEther', keys: ['에테르속성피해보너스', '에테르피해', '에테르속성', '에테르'] },
  { id: 'dmgWind', keys: ['바람속성피해보너스', '바람피해', '바람속성', '바람'] },
];

const ALIASES: Alias[] = [
  ...SUBSTATS.map((s) => ({ id: s.id, keys: SUB_ALIASES[s.id] ?? [], percentHint: s.kind === 'percent' ? true : null, isSub: true })),
  ...MAIN_ALIASES.map((m) => ({ id: m.id, keys: m.keys, percentHint: m.percentHint ?? null, isSub: false })),
];

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function similarity(a: string, b: string): number {
  const n = Math.max(a.length, b.length);
  if (!n) return 0;
  return 1 - editDistance(a, b) / n;
}

interface NameMatch {
  id: SubstatId | MainStatId;
  score: number;
  percentHint: boolean | null;
  isSub: boolean;
}

/** 숫자·단위를 제거한 텍스트 부분으로 옵션명을 찾는다. */
export function matchName(line: string): NameMatch | null {
  const hasPercent = /[%％]/.test(line);
  const raw = norm(line.replace(/[\d.,%]/g, ''));
  if (!raw) return null;
  let best: NameMatch | null = null;
  for (const a of ALIASES) {
    for (const key of a.keys) {
      const k = norm(key);
      if (!k) continue;
      let score = 0;
      if (raw === k) score = 1;
      else if (raw.includes(k)) score = k.length >= 2 ? 0.97 : 0.8;
      else {
        // 부분 문자열 비교(OCR로 앞뒤가 잘린 경우 포함)
        const ratio = similarity(raw, k);
        if (ratio >= 0.72) score = ratio * 0.9;
        else if (raw.length >= 2 && k.startsWith(raw.slice(0, 2))) score = 0.6;
      }
      // '공격력%'와 '공격력'처럼 정규화 후 같은 이름은 단위(%) 유무로 구분한다.
      if (score > 0) {
        if (hasPercent && a.percentHint === true) score += 0.03;
        if (!hasPercent && a.percentHint === null && a.isSub) score += 0.02;
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { id: a.id, score, percentHint: a.percentHint, isSub: a.isSub };
      }
    }
  }
  return best && best.score >= 0.6 ? best : null;
}

/* ------------------------------------------------------------------ */
/* 숫자 파싱                                                           */
/* ------------------------------------------------------------------ */

interface NumberInfo {
  value: number;
  hasPercent: boolean;
  corrected: boolean;
}

function parseNumber(line: string): NumberInfo | null {
  const m = line.match(/(-?\d+(?:[.,]\d+)?)\s*(%|％)?/);
  if (!m) return null;
  let value = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const hasPercent = Boolean(m[2]);
  return { value, hasPercent, corrected: false };
}

/** 옵션별 상한을 넘는 값은 소수점 누락으로 보고 10으로 나눈다(검토 필요 표시). */
function fixDecimal(id: SubstatId | MainStatId, value: number, isPercent: boolean): { value: number; corrected: boolean } {
  const max = SUBSTAT_MAX[id as SubstatId];
  if (max == null) return { value, corrected: false };
  if (value > max * 1.02) {
    const scaled = value / 10;
    if (scaled >= 0.1 && scaled <= max * 1.02) return { value: scaled, corrected: true };
  }
  if (!isPercent && value < 1) return { value, corrected: true };
  return { value, corrected: false };
}

const labelOf = (id: SubstatId | MainStatId): string =>
  SUBSTATS.find((s) => s.id === id)?.label ?? MAIN_STAT_LABEL[id as MainStatId] ?? String(id);

function resolveType(
  id: SubstatId | MainStatId,
  value: number,
  hasPercent: boolean,
  namePercent: boolean | null,
): { ok: boolean; needsReview: boolean; reason: string } {
  const sub = SUBSTATS.find((s) => s.id === id);
  if (!sub) return { ok: true, needsReview: false, reason: '주옵션 후보' };
  if (PERCENT_ONLY.includes(sub.id)) {
    if (!hasPercent) {
      return { ok: true, needsReview: true, reason: '단위(%) 미검출 — 수치를 확인하세요' };
    }
    return { ok: true, needsReview: false, reason: namePercent === true ? 'percent 전용 옵션' : '' };
  }
  if (FLAT_ONLY.includes(sub.id)) {
    if (hasPercent) return { ok: false, needsReview: true, reason: '정수 옵션에 %가 검출됨' };
    if (!Number.isInteger(value)) {
      return { ok: true, needsReview: true, reason: '정수 옵션인데 소수 값 — 확인 필요' };
    }
    return { ok: true, needsReview: false, reason: 'flat 전용 옵션' };
  }
  return { ok: true, needsReview: false, reason: '' };
}

/** 한 줄에 옵션명이 2개 이상이면 분리한다(OCR이 세로 목록을 한 줄로 합친 경우). */
function splitSegments(line: string): string[] {
  const rough = line.split(/\s{2,}|\t|\|/).filter((s) => s.trim());
  if (rough.length > 1) return rough;
  return [line];
}

/* ------------------------------------------------------------------ */
/* 메인 파서                                                           */
/* ------------------------------------------------------------------ */

export function parseOcrText(
  text: string,
  opts: { mainStat?: MainStatId | null; existing?: SubstatId[] } = {},
): ParseResult {
  const warnings: string[] = [];
  const rows: ParsedRow[] = [];
  let mainCandidate: ParsedRow | null = null;
  const existing = new Set(opts.existing ?? []);

  const rawLines = text
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);
  const lines = rawLines.flatMap(splitSegments);

  let pendingName: NameMatch | null = null;
  let pendingRaw = '';

  const push = (name: NameMatch, num: NumberInfo, raw: string) => {
    const isSub = name.isSub;
    const maxSub = SUBSTAT_MAX[name.id as SubstatId];
    // 부옵션 상한을 넘는 수치는 주옵션 수치로 본다(예: 치명타 피해 48%, HP 2200).
    const mainLike = isSub && maxSub != null && num.value > maxSub * 1.05;
    const fixed = isSub && !mainLike ? fixDecimal(name.id, num.value, num.hasPercent) : { value: num.value, corrected: false };
    const value = fixed.value;
    const type = resolveType(name.id, value, num.hasPercent, name.percentHint);
    const numberScore = num.hasPercent ? 1 : name.percentHint === false ? 1 : 0.85;
    const rangeScore = value > 0 && value <= 1000 ? 1 : 0.5;
    const confidence = Math.min(1, 0.45 * name.score + 0.35 * numberScore + 0.2 * rangeScore);
    const isPercent = num.hasPercent ? true : PERCENT_ONLY.includes(name.id as SubstatId) ? true : false;

    const alternatives: ParsedRow['alternatives'] = [];
    if (name.id === 'atkFlat' && num.hasPercent) alternatives.push({ statId: 'atkPct', value, label: '공격력%', confidence: 0.7 });
    if (name.id === 'hpFlat' && num.hasPercent) alternatives.push({ statId: 'hpPct', value, label: 'HP%', confidence: 0.7 });
    if (name.id === 'defFlat' && num.hasPercent) alternatives.push({ statId: 'defPct', value, label: '방어력%', confidence: 0.7 });
    if (name.id === 'penFlat' && num.hasPercent) alternatives.push({ statId: 'penRate', value, label: '관통률', confidence: 0.6 });

    const row: ParsedRow = {
      raw,
      statId: name.id,
      value,
      isPercent,
      confidence: Math.round(confidence * 100) / 100,
      needsReview:
        !type.ok ||
        type.needsReview ||
        confidence < 0.8 ||
        fixed.corrected ||
        (name.id === 'penRate' && isSub === false && opts.mainStat != null),
      reason: fixed.corrected ? `${type.reason ? `${type.reason} · ` : ''}소수점 위치를 보정했습니다(확인 필요)` : type.reason,
      alternatives,
    };

    if (!isSub || mainLike) {
      if (mainLike) {
        row.reason = '부옵션 범위를 넘는 수치 — 주옵션 후보로 분류';
        row.needsReview = false;
      }
      if (!mainCandidate || row.confidence >= mainCandidate.confidence) mainCandidate = row;
      return;
    }

    const subId = name.id as SubstatId;
    if (existing.has(subId)) {
      warnings.push(`이미 입력된 옵션과 중복: ${substatLabel(subId)} — 무시됨`);
      return;
    }
    if (opts.mainStat && (subId as string) === (opts.mainStat as string)) {
      warnings.push(`주옵션과 같은 옵션: ${substatLabel(subId)} — 무시됨`);
      return;
    }
    rows.push(row);
    existing.add(subId);
  };

  for (const line of lines) {
    const name = matchName(line);
    const num = parseNumber(line);

    // 옵션명과 수치가 다른 줄에 있는 경우(예: 이름 줄 → 수치 줄)
    if (!num && name) {
      pendingName = name;
      pendingRaw = line;
      continue;
    }
    if (num && !name && pendingName) {
      push(pendingName, num, `${pendingRaw} ${line}`.trim());
      pendingName = null;
      pendingRaw = '';
      continue;
    }
    if (!num) {
      if (line.replace(/[^\p{L}]/gu, '').length >= 2) warnings.push(`수치 미인식: "${line.slice(0, 40)}"`);
      continue;
    }
    if (!name) {
      warnings.push(`옵션명 미인식: "${line.slice(0, 40)}"`);
      continue;
    }
    push(name, num, line);
    pendingName = null;
    pendingRaw = '';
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

/** 여러 전처리 결과 중 더 잘 읽힌 파싱을 고른다. */
export function pickBestParse(results: ParseResult[]): ParseResult {
  const score = (r: ParseResult) =>
    r.rows.reduce((a, row) => a + row.confidence, 0) +
    r.rows.length * 0.6 +
    (r.mainCandidate ? 0.4 : 0) -
    r.warnings.length * 0.05;
  let best = results[0];
  for (const r of results) if (score(r) > score(best)) best = r;
  return best;
}

export const OCR_PROVIDER_NOTE =
  '이미지/카메라 인식은 로컬 OCR 엔진(CDN 로드)이 필요합니다. 엔진이 없거나 실패하면 상태를 표시하고, 텍스트 붙여넣기 분석은 항상 동작합니다.';
