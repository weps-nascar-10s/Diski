import { MAIN_STAT_LABEL, SLOT_MAIN_STATS, SUBSTAT_IDS } from './defs';
import type {
  BadgeId,
  DiskSnapshotStep,
  DiskState,
  MainStatId,
  RecordOutcome,
  SimStep,
  SubstatEntry,
  SubstatId,
  UpgradeRecord,
} from './types';
import { uid } from './util';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const LEVELS = [0, 3, 6, 9, 12, 15];
const BADGES: BadgeId[] = ['achieved', 'strong', 'possible', 'discouraged', 'discard'];

function normalizeSubs(v: unknown): SubstatEntry[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(isObj)
    .map((o) => ({
      id: str(o.id) as SubstatId,
      rolls: clamp(Math.round(num(o.rolls, 0)), 0, 5),
    }))
    .filter((s) => SUBSTAT_IDS.includes(s.id));
}

function normalizeDisk(v: unknown): DiskState | null {
  if (!isObj(v)) return null;
  const subs = normalizeSubs(v.substats);
  if (subs.length === 0) return null;
  const slot = clamp(Math.round(num(v.slot, 4)), 1, 6);
  const ms = str(v.mainStat) as MainStatId;
  const mainStat: MainStatId = MAIN_STAT_LABEL[ms] ? ms : SLOT_MAIN_STATS[slot][0];
  const level = LEVELS.includes(num(v.level, 0)) ? num(v.level, 0) : 0;
  return {
    slot,
    mainStat,
    level,
    initialLines: num(v.initialLines, 4) === 3 ? 3 : 4,
    setId: typeof v.setId === 'string' ? v.setId : null,
    substats: subs,
  };
}

function normalizeHistory(v: unknown): DiskSnapshotStep[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: DiskSnapshotStep[] = [];
  v.forEach((h, i) => {
    if (!isObj(h)) return;
    const disk = normalizeDisk(h.disk);
    if (!disk) return;
    out.push({
      index: i,
      at: num(h.at, 0),
      label: str(h.label, '변경'),
      changes: Array.isArray(h.changes) ? h.changes.filter((c): c is string => typeof c === 'string') : [],
      disk,
      level: num(h.level, disk.level),
      hits: clamp(Math.round(num(h.hits, 0)), 0, 99),
      target: clamp(Math.round(num(h.target, 1)), 1, 9),
      validLines: clamp(Math.round(num(h.validLines, 0)), 0, 4),
      validRolls: Math.max(0, Math.round(num(h.validRolls, 0))),
      score: clamp(num(h.score, 0), 0, 100),
      successProb: clamp(num(h.successProb, 0), 0, 1),
      expectedHits: Math.max(0, num(h.expectedHits, 0)),
    });
  });
  return out.length ? out : undefined;
}

function normalizeSteps(v: unknown): SimStep[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (s): s is SimStep =>
      isObj(s) &&
      typeof s.level === 'number' &&
      (s.action === 'unlock' || s.action === 'roll' || s.action === 'stop') &&
      typeof s.hitsAfter === 'number',
  );
}

/** CSV/JSON에서 들어온 기록을 안전한 스키마로 정규화한다. */
export function normalizeImportedRecord(raw: unknown): UpgradeRecord | null {
  if (!isObj(raw)) return null;
  const name = str(raw.name).trim();
  const finalSubs = normalizeSubs(raw.finalSubstats);
  if (!name || finalSubs.length === 0) return null;
  const slot = clamp(Math.round(num(raw.slot, 1)), 1, 6);
  const ms = str(raw.mainStat) as MainStatId;
  const mainStat: MainStatId = MAIN_STAT_LABEL[ms] ? ms : SLOT_MAIN_STATS[slot][0];
  const initialSubs = normalizeSubs(raw.initialSubstats);
  const target = clamp(Math.round(num(raw.target, 1)), 1, 9);
  const finalHits = clamp(Math.round(num(raw.finalHits, 0)), 0, 99);
  const goal = typeof raw.goalAchieved === 'boolean' ? raw.goalAchieved : finalHits >= target;
  const badgeRaw = str(raw.badge) as BadgeId;
  const badge: BadgeId = BADGES.includes(badgeRaw) ? badgeRaw : goal ? 'achieved' : 'possible';
  const validRaw = Array.isArray(raw.valid) ? raw.valid.filter((x): x is SubstatId => typeof x === 'string' && SUBSTAT_IDS.includes(x as SubstatId)) : [];
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [];
  const scoreDetail = Array.isArray(raw.scoreDetail)
    ? raw.scoreDetail
        .filter(isObj)
        .map((c) => ({ key: str(c.key), label: str(c.label), value: num(c.value, 0) }))
        .filter((c) => c.label)
    : [];
  const initialLevel = LEVELS.includes(num(raw.initialLevel, 0)) ? num(raw.initialLevel, 0) : 0;
  const outcomeRaw = str(raw.actualOutcome);
  const actualOutcome: RecordOutcome | undefined =
    outcomeRaw === 'keep' || outcomeRaw === 'discard' ? outcomeRaw : undefined;
  return {
    id: uid('rec'),
    name,
    createdAt: num(raw.createdAt, Date.now()),
    origin: raw.origin === 'sim' ? 'sim' : 'manual-calc',
    presetId: str(raw.presetId),
    presetName: str(raw.presetName, 'CSV 복원'),
    profileId: str(raw.profileId),
    profileName: str(raw.profileName, 'CSV 복원'),
    setId: typeof raw.setId === 'string' ? raw.setId : null,
    setName: typeof raw.setName === 'string' && raw.setName ? raw.setName : null,
    slot,
    mainStat,
    initialLines: num(raw.initialLines, finalSubs.length >= 4 ? 4 : 3) === 3 ? 3 : 4,
    initialLevel,
    initialSubstats: initialSubs.length ? initialSubs : finalSubs.map((s) => ({ ...s })),
    finalSubstats: finalSubs,
    steps: normalizeSteps(raw.steps),
    history: normalizeHistory(raw.history),
    valid: validRaw.length ? validRaw : undefined,
    finalHits,
    target,
    goalAchieved: goal,
    finalScore: clamp(num(raw.finalScore, 0), 0, 100),
    scoreDetail,
    grade: str(raw.grade, '—'),
    seed: Math.max(0, Math.round(num(raw.seed, 0))),
    modelVersion: str(raw.modelVersion, 'imported'),
    badge,
    ...(actualOutcome ? { actualOutcome } : {}),
    notes: str(raw.notes),
    tags,
  };
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    if (quoted) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function recordsToCsv(records: UpgradeRecord[]): string {
  const headers = [
    '이름',
    '날짜',
    '슬롯',
    '세트',
    '주옵션',
    '초기 부옵션',
    '최종 부옵션',
    '단계 수',
    '최종 유효 명중',
    '목표',
    '달성',
    '실제 결과',
    '최종 점수',
    '등급',
    '프리셋',
    '프로필',
    '시드',
    '모델 버전',
    '메모',
    '초기 레벨',
    '최초 줄 수',
    '초기 상태(JSON)',
    '유효 옵션',
    '이력 수',
    '원본데이터(JSON)',
  ];
  const rows = records.map((r) => {
    const initialDisk = {
      slot: r.slot,
      mainStat: r.mainStat,
      level: r.initialLevel,
      initialLines: r.initialLines,
      setId: r.setId,
      substats: r.initialSubstats,
    };
    const changeCount = r.steps.length > 0 ? r.steps.filter((s) => s.action !== 'stop').length : Math.max(0, (r.history?.length ?? 0) - 1);
    return [
      r.name,
      new Date(r.createdAt).toISOString(),
      String(r.slot),
      r.setName ?? '',
      String(r.mainStat),
      r.initialSubstats.map((s) => `${s.id}:${s.rolls}`).join(' | '),
      r.finalSubstats.map((s) => `${s.id}:${s.rolls}`).join(' | '),
      String(changeCount),
      String(r.finalHits),
      String(r.target),
      r.goalAchieved ? 'Y' : 'N',
      r.actualOutcome === 'keep' ? '유지' : r.actualOutcome === 'discard' ? '폐기' : '',
      String(r.finalScore),
      r.grade,
      r.presetName,
      r.profileName,
      String(r.seed),
      r.modelVersion,
      r.notes,
      String(r.initialLevel),
      String(r.initialLines),
      JSON.stringify(initialDisk),
      (r.valid ?? []).join('|'),
      String(r.history?.length ?? 0),
      JSON.stringify(r),
    ];
  });
  const csvCell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const body = [headers, ...rows].map((line) => line.map((c) => csvCell(String(c))).join(',')).join('\r\n');
  return `\uFEFF${body}`;
}

export interface CsvImportResult {
  ok: boolean;
  records: UpgradeRecord[];
  warnings: string[];
  error?: string;
  fullRestoreCount: number;
  summaryCount: number;
}

/**
 * Diski.net CSV 가져오기.
 * - 이 앱에서 내보낸 CSV(원본데이터(JSON) 열 포함): 초기 상태·유효 옵션·단계/변경 이력까지 복원.
 * - 원본 열이 없는 예전/외부 CSV: 요약 정보만 복원(초기 상태·이력 손실)하고 경고를 남긴다.
 */
export function parseRecordsCsv(text: string): CsvImportResult {
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    return { ok: false, records: [], warnings: [], error: 'CSV에 데이터 행이 없습니다.', fullRestoreCount: 0, summaryCount: 0 };
  }
  const header = rows[0];
  const at = (name: string) => header.indexOf(name);
  if (at('이름') < 0 || at('최종 점수') < 0) {
    return {
      ok: false,
      records: [],
      warnings: [],
      error: 'Diski.net에서 내보낸 CSV 형식이 아닙니다(이름·최종 점수 열 필요).',
      fullRestoreCount: 0,
      summaryCount: 0,
    };
  }
  const hasRaw = at('원본데이터(JSON)') >= 0;
  const hasInitialDisk = at('초기 상태(JSON)') >= 0;
  const warnings: string[] = [];
  if (hasRaw) {
    warnings.push(
      '원본데이터(JSON) 열을 발견했습니다. 이 앱에서 내보낸 CSV는 초기 상태·유효 옵션·단계/변경 이력까지 복원되며, 가져온 기록에는 새 ID가 부여됩니다.',
    );
  } else {
    warnings.push(
      '원본데이터(JSON) 열이 없어 요약 정보만 복원합니다 — 초기 부옵션·초기 레벨·유효 옵션·단계/변경 이력은 복원되지 않습니다.',
    );
  }
  if (hasInitialDisk) warnings.push('초기 상태(JSON) 열이 있어 초기 부옵션·레벨을 요약 복원에도 사용합니다.');

  const records: UpgradeRecord[] = [];
  let fullRestoreCount = 0;
  let summaryCount = 0;

  rows.slice(1).forEach((row, i) => {
    const get = (name: string) => (at(name) >= 0 ? (row[at(name)] ?? '').trim() : '');
    if (row.every((c) => !c.trim())) return;
    const rawJson = get('원본데이터(JSON)');
    if (rawJson) {
      try {
        const restored = normalizeImportedRecord(JSON.parse(rawJson));
        if (restored) {
          records.push({ ...restored, tags: Array.from(new Set([...restored.tags, 'CSV 복원'])) });
          fullRestoreCount += 1;
          return;
        }
        warnings.push(`${i + 2}행: 원본 JSON 구조를 해석하지 못해 요약 복원으로 대체합니다.`);
      } catch {
        warnings.push(`${i + 2}행: 원본 JSON 문법 오류 — 요약 복원으로 대체합니다.`);
      }
    }

    const name = get('이름');
    if (!name) {
      warnings.push(`${i + 2}행: 이름이 비어 있어 건너뛰었습니다.`);
      return;
    }
    const finalSubs = get('최종 부옵션')
      .split('|')
      .map((x) => x.trim())
      .filter(Boolean)
      .map((part) => {
        const [id, rolls] = part.split(':');
        return { id: id as SubstatId, rolls: Math.max(0, Math.min(5, Number(rolls) || 0)) };
      })
      .filter((s) => SUBSTAT_IDS.includes(s.id));
    if (finalSubs.length === 0) {
      warnings.push(`${i + 2}행: 부옵션을 해석하지 못해 건너뛰었습니다.`);
      return;
    }

    let initialDisk: DiskState | null = null;
    const initialRaw = get('초기 상태(JSON)');
    if (initialRaw) {
      try {
        initialDisk = normalizeDisk(JSON.parse(initialRaw));
      } catch {
        warnings.push(`${i + 2}행: 초기 상태(JSON) 손상 — 초기값을 최종값으로 대체합니다.`);
      }
    }
    const msRaw = get('주옵션') as MainStatId;
    const slot = Math.min(6, Math.max(1, Number(get('슬롯')) || 1));
    const mainStat: MainStatId = MAIN_STAT_LABEL[msRaw] ? msRaw : SLOT_MAIN_STATS[slot]?.[0] ?? 'hpFlat';
    const valid = get('유효 옵션')
      .split('|')
      .map((x) => x.trim())
      .filter((x): x is SubstatId => SUBSTAT_IDS.includes(x as SubstatId));
    const goal = get('달성').toUpperCase() === 'Y';
    const outcomeRaw = get('실제 결과');
    const actualOutcome: RecordOutcome | undefined =
      outcomeRaw === '유지' || outcomeRaw.toLowerCase() === 'keep'
        ? 'keep'
        : outcomeRaw === '폐기' || outcomeRaw.toLowerCase() === 'discard'
          ? 'discard'
          : undefined;
    const createdAt = Date.parse(get('날짜'));
    const restored = normalizeImportedRecord({
      name,
      createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
      origin: 'manual-calc',
      presetId: '',
      presetName: get('프리셋') || 'CSV 가져옴',
      profileId: '',
      profileName: get('프로필') || 'CSV 가져옴',
      setId: initialDisk?.setId ?? null,
      setName: get('세트') || null,
      slot: initialDisk?.slot ?? slot,
      mainStat: initialDisk?.mainStat ?? mainStat,
      initialLines: initialDisk?.initialLines ?? (Number(get('최초 줄 수')) === 3 ? 3 : 4),
      initialLevel: initialDisk?.level ?? (Number(get('초기 레벨')) || 0),
      initialSubstats: initialDisk?.substats ?? finalSubs.map((s) => ({ ...s })),
      finalSubstats: finalSubs,
      steps: [],
      valid,
      finalHits: Number(get('최종 유효 명중')) || 0,
      target: Number(get('목표')) || 1,
      goalAchieved: goal,
      finalScore: Number(get('최종 점수')) || 0,
      scoreDetail: [],
      grade: get('등급') || '—',
      seed: Number(get('시드')) || 0,
      modelVersion: get('모델 버전') || 'csv-import',
      badge: goal ? 'achieved' : 'possible',
      actualOutcome,
      notes: get('메모'),
      tags: ['CSV 가져옴'],
    });
    if (!restored) {
      warnings.push(`${i + 2}행: 필수 값이 부족해 건너뛰었습니다.`);
      return;
    }
    records.push(restored);
    summaryCount += 1;
  });

  if (records.length === 0) {
    return { ok: false, records: [], warnings, error: '가져올 수 있는 기록이 없습니다.', fullRestoreCount: 0, summaryCount: 0 };
  }
  if (fullRestoreCount > 0 && summaryCount > 0) {
    warnings.push(`${summaryCount}건은 원본 JSON이 없거나 손상되어 요약으로 복원했습니다.`);
  }
  return { ok: true, records, warnings, fullRestoreCount, summaryCount };
}
