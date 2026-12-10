import type { BaseStats } from './types';

export interface NanokaEngineSecondary {
  name: string;
  format: string;
  value: number;
}

export interface NanokaEngineBase {
  id: string;
  name: string;
  baseAtk: number;
  secondary: NanokaEngineSecondary;
  randRate: number;
}

interface NanokaExtra {
  prop: number;
  name: string;
  format: string;
  value: number;
}

const MANIFEST_URL = 'https://static.nanoka.cc/manifest.json';
let cachedVersion: string | null = null;

export async function getNanokaVersion(): Promise<string> {
  if (cachedVersion) return cachedVersion;
  const res = await fetch(MANIFEST_URL);
  if (!res.ok) throw new Error(`Nanoka manifest request failed: ${res.status}`);
  const data = await res.json();
  const version = data?.zzz?.live || data?.zzz?.latest;
  if (typeof version !== 'string' || !version) throw new Error('Nanoka version not found');
  cachedVersion = version;
  return version;
}

function norm(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\s·「」'"().,_&+/\\-]/g, '');
}

export async function fetchCharacterIndex(version?: string): Promise<{ version: string; index: Record<string, any> }> {
  const v = version ?? (await getNanokaVersion());
  const res = await fetch(`https://static.nanoka.cc/zzz/${v}/character.json`);
  if (!res.ok) throw new Error(`Nanoka character index request failed: ${res.status}`);
  const index = await res.json();
  return { version: v, index };
}

export function findCharacterId(index: Record<string, any>, name: string, aliases: string[] = []): string | null {
  const queries = [name, ...aliases].map(norm).filter(Boolean);
  if (queries.length === 0) return null;

  // Prefer exact matches first.
  for (const [id, entry] of Object.entries(index)) {
    const names = [entry?.ko, entry?.en, entry?.code].filter((v) => typeof v === 'string').map((v) => norm(v as string));
    if (queries.some((q) => names.some((n) => n === q))) return id;
  }
  // Fall back to substring matches.
  for (const [id, entry] of Object.entries(index)) {
    const names = [entry?.ko, entry?.en, entry?.code].filter((v) => typeof v === 'string').map((v) => norm(v as string));
    if (queries.some((q) => names.some((n) => n.includes(q) || q.includes(n)))) return id;
  }
  return null;
}

function applyExtra(base: Partial<BaseStats>, extra: NanokaExtra): void {
  const isPercent = extra.format.includes('%');
  const value = extra.value;
  switch (extra.name) {
    case 'Base ATK':
      base.atk = (base.atk ?? 0) + value;
      break;
    case 'ATK':
      if (isPercent) base.atk = Math.round((base.atk ?? 0) * (1 + value / 10000));
      else base.atk = (base.atk ?? 0) + value;
      break;
    case 'Base Energy Regen':
      base.energyRegen = (base.energyRegen ?? 0) + value / 100;
      break;
    case 'HP':
      if (isPercent) base.hp = Math.round((base.hp ?? 0) * (1 + value / 10000));
      else base.hp = (base.hp ?? 0) + value;
      break;
    case 'DEF':
      if (isPercent) base.def = Math.round((base.def ?? 0) * (1 + value / 10000));
      else base.def = (base.def ?? 0) + value;
      break;
    case 'Impact':
      if (isPercent) base.impact = Math.round((base.impact ?? 0) * (1 + value / 10000));
      else base.impact = (base.impact ?? 0) + value;
      break;
    case 'CRIT Rate':
      base.critRate = (base.critRate ?? 0) + (isPercent ? value / 100 : value);
      break;
    case 'CRIT DMG':
      base.critDmg = (base.critDmg ?? 0) + (isPercent ? value / 100 : value);
      break;
    case 'PEN Ratio':
      base.penRate = (base.penRate ?? 0) + (isPercent ? value / 100 : value);
      break;
    case 'Anomaly Mastery':
      base.anomalyMastery = (base.anomalyMastery ?? 0) + value;
      break;
    case 'Anomaly Proficiency':
      base.anomalyProficiency = (base.anomalyProficiency ?? 0) + value;
      break;
    default:
      break;
  }
}

export async function fetchCharacterBaseStats(
  name: string,
  aliases: string[] = [],
  role?: string,
): Promise<{ id: string; name: string; version: string; base: Partial<BaseStats> } | null> {
  const { version, index } = await fetchCharacterIndex();
  const id = findCharacterId(index, name, aliases);
  if (!id) return null;

  const res = await fetch(`https://static.nanoka.cc/zzz/${version}/en/character/${id}.json`);
  if (!res.ok) throw new Error(`Nanoka character detail request failed: ${res.status}`);
  const data = await res.json();
  const stats = data.stats ?? {};
  const level6 = data.level?.['6'] ?? {};
  const extra6 = (data.extra_level?.['6']?.extra ?? {}) as Record<string, NanokaExtra>;

  const hp = Math.round((stats.hp_max ?? 0) + ((stats.hp_growth ?? 0) * 59) / 10000 + (level6.hp_max ?? 0));
  const atk = Math.round((stats.attack ?? 0) + ((stats.attack_growth ?? 0) * 59) / 10000 + (level6.attack ?? 0));
  const def = Math.round((stats.defence ?? 0) + ((stats.defence_growth ?? 0) * 59) / 10000 + (level6.defence ?? 0));
  const impact = stats.break_stun ?? 0;
  const critRate = (stats.crit ?? 0) / 100;
  const critDmg = (stats.crit_damage ?? 0) / 100;
  const anomalyMastery = stats.element_abnormal_power ?? 0;
  const anomalyProficiency = stats.element_mystery ?? 0;
  const penRate = stats.pen_rate ?? 0;
  const energyRegenRaw = stats.sp_recover || stats.ep_recover || stats.rp_recover || 0;
  const energyRegen = energyRegenRaw / 100;
  const sheerDmg = (stats.sharp_critical_damage ?? 0) / 100;

  const base: Partial<BaseStats> = {
    hp,
    atk,
    def,
    impact,
    critRate,
    critDmg,
    anomalyMastery,
    anomalyProficiency,
    penRate,
    energyRegen,
    sheerDmg,
  };

  for (const extra of Object.values(extra6)) applyExtra(base, extra);

  if (role === '명파' && (base.impulsePower ?? 0) === 0) {
    base.impulsePower = Math.round((base.hp ?? 0) / 10);
  }

  return { id: String(data.id ?? id), name: data.name ?? name, version, base };
}

export async function fetchEngineIndex(version?: string): Promise<{ version: string; index: Record<string, any> }> {
  const v = version ?? (await getNanokaVersion());
  const res = await fetch(`https://static.nanoka.cc/zzz/${v}/weapon.json`);
  if (!res.ok) throw new Error(`Nanoka weapon index request failed: ${res.status}`);
  const index = await res.json();
  return { version: v, index };
}

export async function fetchEngineBaseStats(id: string, version?: string): Promise<NanokaEngineBase> {
  const v = version ?? (await getNanokaVersion());
  const res = await fetch(`https://static.nanoka.cc/zzz/${v}/en/weapon/${id}.json`);
  if (!res.ok) throw new Error(`Nanoka weapon detail request failed: ${res.status}`);
  const data = await res.json();
  const level60 = data.level?.['60'] ?? data.level?.['6'] ?? {};
  const stars5 = data.stars?.['5'] ?? {};
  const baseAtk = Math.floor(
    (data.base_property?.value ?? 0) * (1 + (level60.rate ?? 0) / 10000 + (stars5.star_rate ?? 0) / 10000),
  );
  const randRate = stars5.rand_rate ?? 0;
  const secondary: NanokaEngineSecondary = {
    name: data.rand_property?.name ?? '',
    format: data.rand_property?.format ?? '',
    value: data.rand_property?.value ?? 0,
  };

  return {
    id: String(data.id ?? id),
    name: data.name ?? id,
    baseAtk,
    secondary,
    randRate,
  };
}

export function applyEngineToBase(base: BaseStats, engine: NanokaEngineBase): BaseStats {
  const next: BaseStats = { ...base };
  next.atk = (next.atk ?? 0) + engine.baseAtk;

  const isPercent = engine.secondary.format.includes('%');
  const finalSecondary = Math.round(engine.secondary.value * (1 + engine.randRate / 10000));

  switch (engine.secondary.name) {
    case 'CRIT Rate':
      next.critRate = (next.critRate ?? 0) + (isPercent ? finalSecondary / 100 : finalSecondary);
      break;
    case 'CRIT DMG':
      next.critDmg = (next.critDmg ?? 0) + (isPercent ? finalSecondary / 100 : finalSecondary);
      break;
    case 'PEN Ratio':
      next.penRate = (next.penRate ?? 0) + (isPercent ? finalSecondary / 100 : finalSecondary);
      break;
    case 'Energy Regen':
      next.energyRegen = isPercent
        ? (next.energyRegen ?? 0) * (1 + finalSecondary / 10000)
        : (next.energyRegen ?? 0) + finalSecondary;
      break;
    case 'Anomaly Mastery':
      // 데이터의 value는 기준점(basis point)이라 %로 환산해 기본값에 곱한다.
      next.anomalyMastery = Math.round((next.anomalyMastery ?? 0) * (1 + finalSecondary / 10000));
      break;
    case 'Anomaly Proficiency':
      next.anomalyProficiency = (next.anomalyProficiency ?? 0) + finalSecondary;
      break;
    case 'HP':
      if (isPercent) next.hp = Math.round((next.hp ?? 0) * (1 + finalSecondary / 10000));
      else next.hp = (next.hp ?? 0) + finalSecondary;
      break;
    case 'ATK':
      if (isPercent) next.atk = Math.round((next.atk ?? 0) * (1 + finalSecondary / 10000));
      else next.atk = (next.atk ?? 0) + finalSecondary;
      break;
    case 'DEF':
      if (isPercent) next.def = Math.round((next.def ?? 0) * (1 + finalSecondary / 10000));
      else next.def = (next.def ?? 0) + finalSecondary;
      break;
    case 'Impact':
      if (isPercent) next.impact = Math.round((next.impact ?? 0) * (1 + finalSecondary / 10000));
      else next.impact = (next.impact ?? 0) + finalSecondary;
      break;
    default:
      break;
  }

  return next;
}