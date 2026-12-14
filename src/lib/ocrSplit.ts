/**
 * 디스크 OCR 분업.
 *
 * - 한글(디스크 이름·주옵션 이름·부옵션 이름)은 PaddleOCR이 읽는다.
 * - 숫자(디스크 번호·레벨·주옵션 수치·부옵션 수치)는 Tesseract가 읽는다.
 *
 * 각 좌표 영역을 왼쪽(이름)과 오른쪽(수치)으로 나눠 서로 다른 엔진에 준다.
 * 이름 칸에 붙은 '+1'(강화 횟수)은 Paddle 결과에서 먼저 찾는다.
 * 이름이 흐리면 Tesseract가 왼쪽 칸만 다시 읽어 '+N'만 꺼낸다.
 * '+1'은 '9.6%'보다 짧아서 더 안정적으로 읽히기 때문이다.
 * 수치가 흔들렸을 때는 '+N'으로 값을 계산하고, 그 외에는 읽은 수치를 보정해 쓴다.
 */
import { MAIN_STAT_LABEL, SLOT_MAIN_STATS, SUBSTATS, mainStatLabel, substatLabel, substatMeta } from './defs';
import { MAIN_STAT_MAX } from './damageImport';
import { STAT_RULES } from './validation/statRules';
import { validateStatValue } from './validation/statValidator';
import { matchName, parseOcrText, type ParsedRow, type ParseResult } from './ocr';
import {
  SCREEN_OCR_CROPS,
  getOcrBaseResolution,
  getOcrSplit,
  getScreenOcrCrops,
  type OcrCrop,
} from './ocrLayout';
import { findSetByName, findSetByNameFuzzy, SET_CATALOG, normalizeSearch } from './catalog';
import { recognizeParsed, type RecognitionSource, type RecognizedDisk } from './recognition';
import type { DiskState, MainStatId, SubstatId } from './types';

export type OcrEngine = 'paddle' | 'tesseract';
export type OcrPartKind = 'name' | 'value' | 'full';

export interface OcrPart {
  /** 'sub1:name'처럼 영역과 조각을 합친 id. */
  id: string;
  cropId: OcrCrop['id'];
  kind: OcrPartKind;
  engine: OcrEngine;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 보조 조각. 첫 읽기가 실패했을 때만 쓴다. */
  backup?: boolean;
}

interface PartSpec {
  id: OcrCrop['id'];
  engine: OcrEngine;
  /** 값이 있으면 이름/수치로 나눈다. */
  nameShare?: number;
  /** 첫 읽기가 실패했을 때만 읽는 보조 조각. */
  backup?: boolean;
  /** 보조 조각이 볼 곳. 이름(왼쪽) 또는 수치(오른쪽/줄 전체). */
  target?: 'name' | 'value';
}

/**
 * 기본 분업. 숫자 영역(번호·레벨)은 Tesseract가, 이름은 PaddleOCR이 맡는다.
 * 나누는 위치는 설정에서 바꿀 수 있다.
 */
const PART_SPECS: PartSpec[] = [
  { id: 'setName', engine: 'paddle' },
  { id: 'slot', engine: 'tesseract' },
  { id: 'level', engine: 'tesseract' },
  { id: 'mainName', engine: 'paddle', nameShare: 1 },
  { id: 'sub1', engine: 'paddle', nameShare: 1 },
  { id: 'sub2', engine: 'paddle', nameShare: 1 },
  { id: 'sub3', engine: 'paddle', nameShare: 1 },
  { id: 'sub4', engine: 'paddle', nameShare: 1 },
  // 첫 읽기 실패용 보조 조각. 평소에는 엔진을 돌리지 않는다.
  { id: 'slot', engine: 'paddle', backup: true },
  { id: 'level', engine: 'paddle', backup: true },
  { id: 'sub1', engine: 'tesseract', backup: true },
  { id: 'sub2', engine: 'tesseract', backup: true },
  { id: 'sub3', engine: 'tesseract', backup: true },
  { id: 'sub4', engine: 'tesseract', backup: true },
  // 이름을 잘못 읽었을 때 왼쪽 조각에서 '+N'만 다시 읽는다. 9.6%보다 짧고 쉽다.
  { id: 'sub1', engine: 'tesseract', nameShare: 1, backup: true, target: 'name' },
  { id: 'sub2', engine: 'tesseract', nameShare: 1, backup: true, target: 'name' },
  { id: 'sub3', engine: 'tesseract', nameShare: 1, backup: true, target: 'name' },
  { id: 'sub4', engine: 'tesseract', nameShare: 1, backup: true, target: 'name' },
];

/** 지금 설정된 좌표에서 엔진별 조각 목록을 만든다. */
export function buildOcrParts(crops: OcrCrop[] = SCREEN_OCR_CROPS): OcrPart[] {
  const split = getOcrSplit();
  const out: OcrPart[] = [];
  for (const spec of PART_SPECS) {
    const crop = crops.find((c) => c.id === spec.id);
    if (!crop) continue;
    if (spec.nameShare == null) {
      out.push({
        id: `${spec.id}:${spec.backup ? 'backup' : 'full'}`,
        cropId: spec.id,
        kind: 'full',
        engine: spec.engine,
        label: crop.label,
        x: crop.x,
        y: crop.y,
        w: crop.w,
        h: crop.h,
        backup: spec.backup,
      });
      continue;
    }
    const share = spec.id === 'mainName' ? split.mainShare : split.subShare;
    if (spec.backup) {
      if (spec.target === 'name') {
        // 왼쪽 조각에서 '+N'만 읽는다. 음수 부호·숫자만 남긴다.
        out.push({
          id: `${spec.id}:rolls`,
          cropId: spec.id,
          kind: 'name',
          engine: spec.engine,
          label: `${crop.label} +N`,
          x: crop.x,
          y: crop.y,
          w: crop.w * share,
          h: crop.h,
          backup: true,
        });
        continue;
      }
      // 수치 보조 조각은 줄 전체를 준다. 오른쪽 끝 숫자를 고른다.
      out.push({
        id: `${spec.id}:valueFull`,
        cropId: spec.id,
        kind: 'value',
        engine: spec.engine,
        label: `${crop.label} 수치(전체)`,
        x: crop.x,
        y: crop.y,
        w: crop.w,
        h: crop.h,
        backup: true,
      });
      continue;
    }
    out.push({
      id: `${spec.id}:name`,
      cropId: spec.id,
      kind: 'name',
      engine: 'paddle',
      label: `${crop.label} 이름`,
      x: crop.x,
      y: crop.y,
      w: crop.w * share,
      h: crop.h,
    });
    out.push({
      id: `${spec.id}:value`,
      cropId: spec.id,
      kind: 'value',
      engine: 'tesseract',
      label: `${crop.label} 수치`,
      x: crop.x + crop.w * share,
      y: crop.y,
      w: crop.w * (1 - share),
      h: crop.h,
    });
  }
  return out;
}

export interface OcrDivisionRow {
  area: string;
  role: string;
}

/**
 * 실제 조각 설정에서 분담표를 만든다. 설정 화면에 보여 주기 때문에
 * 표와 실제 동작이 어긋나지 않는다. px는 지금 기준 해상도 값이다.
 */
export function describeOcrDivision(crops: OcrCrop[] = getScreenOcrCrops()): OcrDivisionRow[] {
  const split = getOcrSplit();
  const base = getOcrBaseResolution();
  const px = (ratio: number) => Math.max(1, Math.round(ratio * base.width));
  const pct = (share: number) => `${Math.round(share * 100)}%`;
  const find = (id: OcrCrop['id']): OcrCrop =>
    crops.find((c) => c.id === id) ?? SCREEN_OCR_CROPS.find((c) => c.id === id) ?? crops[0];

  const rows: OcrDivisionRow[] = [];
  const name = find('setName');
  rows.push({ area: `${name.label} · ${px(name.w)}px`, role: 'PaddleOCR · 칸 전체' });
  for (const id of ['slot', 'level'] as const) {
    const crop = find(id);
    rows.push({ area: `${crop.label} · ${px(crop.w)}px`, role: 'Tesseract · 칸 전체 · 실패 시 Paddle' });
  }
  const main = find('mainName');
  rows.push({
    area: main.label,
    role: `PaddleOCR 이름 ${pct(split.mainShare)} ${px(main.w * split.mainShare)}px · Tesseract 수치 ${pct(1 - split.mainShare)} ${px(main.w * (1 - split.mainShare))}px`,
  });
  for (const id of ['sub1', 'sub2', 'sub3', 'sub4'] as const) {
    const crop = find(id);
    rows.push({
      area: crop.label,
      role: `PaddleOCR 이름 ${pct(split.subShare)} ${px(crop.w * split.subShare)}px · Tesseract 수치 ${pct(1 - split.subShare)} ${px(crop.w * (1 - split.subShare))}px · +N은 왼쪽에서`,
    });
  }
  return rows;
}

/* ------------------------------------------------------------------ */
/* 글자 읽기                                                           */
/* ------------------------------------------------------------------ */

export interface NameReading {
  id: SubstatId | MainStatId;
  isSub: boolean;
  label: string;
  score: number;
  /** 이름 옆에 붙은 '+1'. 강화 횟수 참고 값이다. */
  rollHint: number | null;
}

/** 이름 조각에서 옵션 이름과 '+N'을 읽는다. 숫자 수치는 쓰지 않는다. */
export function readNamePart(text: string): NameReading | null {
  const cleaned = text.replace(/[|丨]/g, ' ').trim();
  if (!cleaned) return null;
  const match = matchName(cleaned);
  if (!match) return null;
  const isSub = SUBSTATS.some((s) => s.id === match.id);
  const roll = cleaned.match(/\+\s*([1-5])(?![\d.])/);
  return {
    id: match.id,
    isSub,
    label: isSub
      ? substatLabel(match.id as SubstatId)
      : mainStatLabel(match.id as MainStatId),
    score: match.score,
    rollHint: roll ? Number(roll[1]) : null,
  };
}

/** 수치 조각에서 숫자를 읽는다. 단위(%)는 옵션 종류를 따른다. */
export function readNumberPart(text: string): { value: number; hasPercent: boolean; leadingZero: boolean } | null {
  const cleaned = text
    .replace(/[%％]/g, '%')
    .replace(/[Oo]/g, '0')
    .replace(/[lI]/g, '1')
    .replace(/[Ss]/g, '5')
    .replace(/(\d)\s*[.,]\s*(\d)/g, '$1.$2')
    .replace(/(\d)\s+(\d)/g, '$1$2')
    .replace(/[^0-9.%]/g, ' ')
    .trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const raw = match[1];
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return {
    value,
    hasPercent: cleaned.includes('%'),
    leadingZero: /^0\d/.test(raw.replace('.', '')),
  };
}

function nearestOf(values: number[], value: number): number {
  return values.reduce((best, next) => (Math.abs(next - value) < Math.abs(best - value) ? next : best), values[0]);
}

export interface AlignedValue {
  value: number;
  rolls: number;
  /** 실제 롤 값으로 고쳤는지. */
  corrected: boolean;
  valid: boolean;
  note: string;
}

/**
 * 왼쪽 조각에서 읽은 글자에서 '+N'의 숫자만 꺼낸다.
 * 부옵션 강화 횟수는 1~5뿐이다. 5를 넘거나 자릿수가 여러 개면 잘못 읽은 것으로 버린다.
 */
/**
 * 이름 조각을 더 읽을지 판단한다.
 * 확실한 이름이 나왔거나 두 장이 같은 옵션을 가리키면 다음 장을 생략한다.
 */
export function nameReadEnough(texts: string[], precise: boolean): boolean {
  const last = texts[texts.length - 1] ?? '';
  if (!last) return false;
  if (!precise) return true;
  const parsed = readNamePart(last);
  if (!parsed) return texts.length >= 3;
  if (parsed.score >= 0.88) return true;
  const ids = texts.map((t) => readNamePart(t)?.id).filter(Boolean) as string[];
  return ids.length >= 2 && ids.every((id) => id === ids[0]);
}

/** 수치 조각을 더 읽을지 판단한다. 두 장이 같은 숫자면 다음 장을 생략한다. */
export function valueReadEnough(texts: string[], precise: boolean): boolean {
  const last = texts[texts.length - 1] ?? '';
  if (!last) return false;
  if (!precise) return true;
  // 2장이 같은 숫자면 3장은 보지 않는다.
  if (texts.length >= 2 && new Set(texts).size === 1) return true;
  return texts.length >= 3;
}

export function readRollCount(text: string): number | null {
  const digits = text.replace(/[^0-9]/g, '');
  return /^[1-5]$/.test(digits) ? Number(digits) : null;
}

/** '+N'에서 실제 부옵션 값을 계산한다. 첫 등장이 1롤이므로 (N+1)배다. */
export function impliedSubstatValue(id: SubstatId, rolls: number): number {
  const rule = STAT_RULES[id];
  const base = rule?.baseValue ?? substatMeta(id).roll;
  const factor = Math.max(1, Math.min(6, rolls + 1));
  return rule?.kind === 'percent' ? Math.round(base * factor * 10) / 10 : Math.round(base * factor);
}

/**
 * 부옵션 수치를 실제로 나올 수 있는 값에 맞춘다.
 * 예: 9.0% → 9.6%(치명타 피해 2롤), 96 → 9.6. 수치가 없으면 '+N'으로 계산한다.
 * preferRolls가 참이고 수치가 흔들렸다면 '+N'으로 계산한 값을 쓴다.
 */
export function alignSubstatValue(
  id: SubstatId,
  read: { value: number } | null,
  rollHint: number | null,
  preferRolls = false,
): AlignedValue {
  // 강화 횟수는 1~5뿐이다. 범위를 벗어난 힌트는 무시한다.
  if (rollHint != null && (!Number.isInteger(rollHint) || rollHint < 1 || rollHint > 5)) rollHint = null;
  const rule = STAT_RULES[id];
  const base = rule?.baseValue ?? substatMeta(id).roll;
  const possible = rule?.possibleValues ?? [];
  const max = possible.length ? possible[possible.length - 1] : base * 6;
  const tolerance = rule?.kind === 'percent' ? 0.9 : 3;

  if (read == null) {
    if (rollHint == null) return { value: 0, rolls: 0, corrected: false, valid: false, note: '수치를 읽지 못했습니다' };
    const value = Math.round(base * (rollHint + 1) * 10) / 10;
    return { value, rolls: rollHint, corrected: true, valid: true, note: `수치를 못 읽어 '+${rollHint}'로 계산` };
  }

  let value = read.value;
  let note = '';
  let corrected = false;
  // 소수점을 놓친 값(96 → 9.6)을 먼저 되돌린다.
  while (value > max * 1.02 && value / 10 >= 0.1) {
    value /= 10;
    corrected = true;
  }
  const nearest = nearestOf(possible.length ? possible : [value], value);
  if (Math.abs(nearest - value) <= tolerance + base * 0.3) {
    if (Math.abs(nearest - value) > 0.001) {
      corrected = true;
      note = `${read.value}%처럼 읽어 ${nearest}로 보정`;
    }
    value = nearest;
  }
  const rolls = Math.max(0, Math.min(5, Math.round(value / base) - 1));
  if (rollHint != null && rollHint !== rolls) {
    const implied = impliedSubstatValue(id, rollHint);
    const impliedValid = validateStatValue(id, implied, rule?.kind === 'percent').status === 'VALID';
    if (preferRolls && corrected && impliedValid) {
      // 수치를 정확히 읽지 못했다면 짧고 선명한 '+N'을 믿는다.
      return {
        value: implied,
        rolls: rollHint,
        corrected: true,
        valid: true,
        note: `수치 ${read.value} 대신 '+${rollHint}'로 ${implied} 계산`,
      };
    }
    note = `${note ? `${note} · ` : ''}'+${rollHint}'와 수치가 달라 수치를 따름`;
  }
  const valid = validateStatValue(id, value, rule?.kind === 'percent').status === 'VALID';
  if (!valid && rollHint != null) {
    // 읽은 수치가 그 옵션에 나올 수 없는 값이면 '+N'으로 다시 계산한다.
    const implied = impliedSubstatValue(id, rollHint);
    if (validateStatValue(id, implied, rule?.kind === 'percent').status === 'VALID') {
      return {
        value: implied,
        rolls: rollHint,
        corrected: true,
        valid: true,
        note: `수치 ${read.value}이(가) 맞지 않아 '+${rollHint}'로 ${implied} 계산`,
      };
    }
  }
  return { value, rolls, corrected: corrected || !valid, valid, note };
}

/** 주옵션 종류별 고정 수치(+15 기준). 디스크 주옵션은 종류가 같으면 값도 같다. */
export function fixedMainValue(id: MainStatId): number | null {
  const max = MAIN_STAT_MAX[id];
  return max != null && max > 0 ? max : null;
}

const FLAT_MAIN: MainStatId[] = ['hpFlat', 'atkFlat', 'defFlat', 'anomalyMastery'];
const isPercentMain = (id: MainStatId): boolean => !FLAT_MAIN.includes(id);

/**
 * 줄 전체에서 마지막 숫자를 꺼낸다. 수치는 오른쪽 끝에 있기 때문에
 * 앞에 '+1'이 붙어도 마지막 숫자가 실제 값이다.
 */
export function readLastNumberText(text: string): string {
  const cleaned = text.replace(/,/g, '.').replace(/[^\d.]+/g, ' ');
  const matches = cleaned.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return '';
  return matches[matches.length - 1];
}

/** 숫자 텍스트에서 1~6(번호)이나 0~15(레벨)를 읽는다. */
function readSmallNumber(text: string, max: number): number | null {
  const cleaned = text
    .replace(/[lI]/g, '1')
    .replace(/[Oo]/g, '0')
    .replace(/[sS]/g, '5')
    .replace(/[^\d]/g, ' ');
  const match = cleaned.match(/\d{1,2}/);
  if (!match) return null;
  const n = Number(match[0]);
  if (!Number.isFinite(n) || n > max) return null;
  return n;
}

/* ------------------------------------------------------------------ */
/* 인식 결과 조립                                                       */
/* ------------------------------------------------------------------ */

export interface SplitReadings {
  source: RecognitionSource;
  setName: string;
  slot: string;
  level: string;
  mainName: string;
  mainValue: string;
  /**
   * 주옵션 수치 처리.
   * - auto: +15이거나 레벨을 모르면 고정값, 아니면 읽은 값 (마이디스크)
   * - fixed: 항상 +15 고정값 (프리셋)
   * - none: 수치를 쓰지 않는다 (강화확률)
   */
  mainValueMode?: 'auto' | 'fixed' | 'none';
  /** rolls는 왼쪽 조각을 Tesseract로 따로 읽은 '+N'이다. */
  subs: { name: string; value: string; rolls?: number | null }[];
  fallbackDisk?: DiskState | null;
}

function setFromText(text: string): string | null {
  const line = text.trim();
  if (!line) return null;
  const direct = findSetByName(line);
  if (direct) return direct.id;
  const fuzzy = findSetByNameFuzzy(line);
  if (fuzzy) return fuzzy.entry.id;
  const normalized = normalizeSearch(line);
  const found = SET_CATALOG.find(
    (s) =>
      normalized.includes(normalizeSearch(s.name)) ||
      (s.aliases ?? []).some((a) => normalized.includes(normalizeSearch(a))),
  );
  return found?.id ?? null;
}

/**
 * 분업해서 읽은 글자를 하나의 디스크 결과로 만든다.
 * 수치는 Tesseract를 믿고, 이름은 Paddle을 믿는다.
 */
export function recognizeSplit(input: SplitReadings): RecognizedDisk {
  const slot = readSmallNumber(input.slot, 6);
  const level = readSmallNumber(input.level, 15);
  const warnings: string[] = [];
  const rows: ParsedRow[] = [];
  const seen = new Set<string>();

  // 주옵션: 이름은 Paddle, 수치는 고정값을 쓴다.
  let mainCandidate: ParsedRow | null = null;
  const mainName = readNamePart(input.mainName);
  if (mainName) {
    const id = mainName.id as MainStatId;
    const allowed = slot ? SLOT_MAIN_STATS[slot] ?? [] : [];
    const canBeMain = MAIN_STAT_MAX[id] != null || MAIN_STAT_LABEL[id] != null;
    if (canBeMain && (allowed.length === 0 || allowed.includes(id))) {
      const mode = input.mainValueMode ?? 'auto';
      const read = readNumberPart(input.mainValue);
      const fixed = fixedMainValue(id);
      // +15(또는 레벨 미확인)면 주옵션 수치는 고정값이 맞다. 프리셋은 항상 +15다.
      const useFixed = fixed != null && (mode === 'fixed' || (mode === 'auto' && (level == null || level >= 15)));
      // 강화확률은 수치가 필요 없다. 종류만 알면 된다.
      const value = mode === 'none' ? (fixed ?? 0) : useFixed ? (fixed as number) : (read?.value ?? fixed ?? 0);
      mainCandidate = {
        raw: `${input.mainName} ${input.mainValue}`.trim(),
        statId: id,
        value,
        isPercent: isPercentMain(id),
        confidence: Math.min(1, 0.55 + mainName.score * 0.45),
        needsReview: mainName.score < 0.8,
        reason: mode === 'none' ? '주옵션 종류만 사용' : useFixed ? '주옵션 고정 수치 적용' : '',
        alternatives: [],
      };
    } else if (allowed.length > 0) {
      warnings.push(`주옵션 ${mainName.label}이(가) ${slot}번에 올 수 없습니다`);
    }
  }
  if (!mainCandidate) warnings.push('주옵션 이름을 읽지 못했습니다');

  // 부옵션 4줄: 이름은 Paddle, 수치는 Tesseract.
  for (const sub of input.subs) {
    const name = readNamePart(sub.name);
    if (!name || !name.isSub) continue;
    const id = name.id as SubstatId;
    if (seen.has(id)) {
      warnings.push(`${substatLabel(id)}: 중복 줄 — 무시`);
      continue;
    }
    if (mainCandidate && id === (mainCandidate.statId as string)) {
      warnings.push(`${substatLabel(id)}: 주옵션과 중복 — 무시`);
      continue;
    }
    // '+N'은 Paddle 이름에서 먼저 찾고, 없으면 Tesseract가 왼쪽에서 읽은 값을 쓴다.
    // 강화 횟수는 1~5뿐이므로 범위를 벗어난 값은 쓰지 않는다.
    const tesseractRolls =
      sub.rolls != null && Number.isInteger(sub.rolls) && sub.rolls >= 1 && sub.rolls <= 5 ? sub.rolls : null;
    const rollHint = name.rollHint ?? tesseractRolls;
    const aligned = alignSubstatValue(id, readNumberPart(sub.value), rollHint, sub.rolls != null);
    if (!aligned.valid) {
      warnings.push(`${substatLabel(id)}: ${aligned.note || '값을 확인하지 못했습니다'}`);
      continue;
    }
    seen.add(id);
    rows.push({
      raw: `${sub.name} ${sub.value}`.trim(),
      statId: id,
      value: aligned.value,
      isPercent: STAT_RULES[id]?.kind === 'percent',
      confidence: Math.min(1, 0.5 + name.score * 0.4 + (aligned.corrected ? 0 : 0.1)),
      needsReview: name.score < 0.8 || aligned.corrected,
      reason: aligned.note,
      alternatives: [],
    });
  }

  if (rows.length < 3) {
    warnings.push(`부옵션을 ${rows.length}줄만 읽었습니다`);
  }

  const parsed: ParseResult = { rows, mainCandidate, warnings };

  // 번호·레벨·세트는 텍스트로 넘겨 기존 검증을 그대로 쓴다.
  const text = [
    input.setName.trim(),
    slot != null ? `[${slot}]` : '',
    level != null ? `+${level}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const result = recognizeParsed(parsed, {
    text,
    source: input.source,
    layoutScore: 0.85,
    layoutDetected: true,
    fallbackDisk: input.fallbackDisk ?? null,
    ignoreMainValue: input.mainValueMode === 'none',
  });

  // 세트 이름은 분업 결과를 우선한다(Paddle이 한글에 강하다).
  const setId = setFromText(input.setName) ?? result.setId;
  const merged = Array.from(new Set([...result.warnings, ...warnings]));
  return {
    ...result,
    setId,
    disk: result.disk ? { ...result.disk, setId } : null,
    warnings: merged,
    rawText: [input.setName, input.slot, input.level, input.mainName, input.mainValue]
      .concat(input.subs.flatMap((s) => [s.name, s.value]))
      .join('\n'),
  };
}

/** 분업 결과가 비었을 때 쓰는 마지막 보루. 지금까지의 통합 파서를 그대로 돌린다. */
export function recognizeSplitFallback(text: string, source: RecognitionSource, fallbackDisk?: DiskState | null): RecognizedDisk {
  const parsed = parseOcrText(text, { mainStat: null });
  return recognizeParsed(parsed, {
    text,
    source,
    layoutScore: 0.8,
    layoutDetected: true,
    fallbackDisk: fallbackDisk ?? null,
  });
}
