import type { BuildStatId } from '../types';
import { potentialSelfEffects } from './potential';

/**
 * Nanoka 3.5 데이터 기준으로 확인한 캐릭터 효과.
 * 확인하지 못한 캐릭터는 자동 수치를 넣지 않는다. 프리셋의 수동 효과로 보완한다.
 */
export type EffectStats = Partial<Record<BuildStatId, number>>;

export interface CharacterEffectInput {
  characterId: string;
  mindscape: number;
  coreLevel: number;
  /** 잠재력 영상 0~6. 가장 높은 단계 하나만 적용한다. */
  potential?: number;
  /** 잠재력 계산용 현재 에너지 자동 회복. */
  energyRegen?: number;
  additionalAbility: boolean;
  /** 디스크까지 포함한, 코어·추가 능력 적용 전 치명타 확률. */
  critRate: number;
  /** 조건부(치명타 초과분 등) 효과 포함 여부. false면 마을 기준. */
  includeConditional?: boolean;
}

export function characterEffects(input: CharacterEffectInput): { stats: EffectStats; notes: string[] } {
  const stats: EffectStats = {};
  const notes: string[] = [];
  const { characterId, mindscape, coreLevel, additionalAbility, critRate } = input;
  const includeConditional = input.includeConditional !== false;

  if (characterId === 'secillia') {
    // Nanoka 1671 코어 패시브 1~6단계. 6단계: 팀 공격력 +200,
    // 치확 50% 초과분 1%당 +20, 추가 공격력 최대 +1000.
    const CORE_BASE = [117, 133, 150, 167, 183, 200];
    const CORE_PER_CRIT = [11.7, 13.3, 15, 16.7, 18.3, 20];
    const CORE_CAP = [585, 665, 750, 835, 915, 1000];
    if (coreLevel > 0) {
      const idx = Math.max(1, Math.min(6, Math.round(coreLevel))) - 1;
      const mult = mindscape >= 2 ? 1.35 : 1;
      const baseFlat = CORE_BASE[idx] * mult;
      stats.atkFlat = (stats.atkFlat ?? 0) + baseFlat;
      if (includeConditional) {
        const over = Math.max(0, critRate - 50);
        const excess = Math.min(CORE_CAP[idx], over * CORE_PER_CRIT[idx]) * mult;
        stats.atkFlat = (stats.atkFlat ?? 0) + excess;
        notes.push(
          `세실리아 코어 패시브: 고정 공격력 +${(baseFlat + excess).toFixed(1)}${
            mindscape >= 2 ? ' (2돌 팀 공격력 +35% 반영)' : ''
          }`,
        );
      } else {
        notes.push(
          `세실리아 코어 패시브: 고정 공격력 +${baseFlat.toFixed(1)}${
            mindscape >= 2 ? ' (2돌 팀 공격력 +35% 반영)' : ''
          }`,
        );
      }
    }
    // 추가 능력: 치확 50% 초과분 1%당 이상 장악력 +2, 최대 +100. (조건부)
    if (additionalAbility && includeConditional) {
      const mastery = Math.min(100, Math.max(0, critRate - 50) * 2);
      stats.anomalyMastery = (stats.anomalyMastery ?? 0) + mastery;
      if (mastery > 0) notes.push(`세실리아 추가 능력: 이상 장악력 +${mastery.toFixed(1)}`);
    }
    // 1돌: 아군 모든 속성 저항 무시는 총스탯이 아니라 시너지 계산에서 다룬다.
    if (mindscape >= 1) notes.push('세실리아 1돌: 아군 모든 속성 저항 무시 15%는 파티 시너지 계산에 반영합니다.');
  }

  if (characterId === 'zero-anby') {
    if (additionalAbility) {
      stats.critRate = (stats.critRate ?? 0) + 10;
      notes.push('0호·엔비 추가 능력: 치명타 확률 +10%');
    }
    if (mindscape >= 2) {
      stats.critRate = (stats.critRate ?? 0) + 12;
      notes.push('0호·엔비 2돌: 치명타 확률 +12%');
    }
  }

  if (characterId === 'orphie') {
    if (coreLevel > 0) {
      const value = 25 * Math.min(1, coreLevel / 6);
      stats.critRate = (stats.critRate ?? 0) + value;
      notes.push(`오피 핵심 패시브: 치명타 확률 +${value.toFixed(1)}%`);
    }
  }

  const potential = potentialSelfEffects({
    characterId,
    potential: input.potential,
    additionalAbility,
    energyRegen: input.energyRegen,
  });
  for (const [key, value] of Object.entries(potential.stats)) {
    const stat = key as BuildStatId;
    stats[stat] = (stats[stat] ?? 0) + (value as number);
  }
  notes.push(...potential.notes);

  return { stats, notes };
}

/**
 * W-엔진 패시브 중 총스탯에 직접 닿는 효과.
 * 14167은 2스택 기준이다. 조건부 효과는 기본 발동으로 계산한다.
 */
export function engineEffects(
  engineId: string | null | undefined,
  rank: number,
  characterId: string | undefined,
  includeConditional: boolean = true,
): { stats: EffectStats; notes: string[] } {
  const stats: EffectStats = {};
  const notes: string[] = [];
  if (!engineId) return { stats, notes };
  const r = Math.max(1, Math.min(5, Math.round(rank || 1)));

  if (engineId === '14167' && characterId === 'secillia') {
    const atkPct = [10, 11.5, 13, 14.5, 16][r - 1];
    const teamDmg = [24, 27.6, 31.2, 34.8, 38.4][r - 1];
    const selfDmg = [16, 18.4, 20.8, 23.2, 25.6][r - 1];
    stats.atkPct = (stats.atkPct ?? 0) + atkPct;
    stats.dmgPct = (stats.dmgPct ?? 0) + teamDmg + selfDmg;
    notes.push(
      `바다 심장의 잃어버린 진주 ${r}재: 2스택 공격력 +${atkPct}%, 피해 +${(teamDmg + selfDmg).toFixed(1)}%`,
    );
  }

  if (engineId === '14130') {
    const critRate = [20, 23, 26, 29, 32][r - 1];
    stats.critRate = (stats.critRate ?? 0) + critRate;
    notes.push(`소란한 총성과 화염 ${r}재: 치명타 확률 +${critRate}%`);
  }

  if (engineId === '14138') {
    const base = [30, 34.5, 39, 43.5, 48][r - 1];
    const perStack = [10, 11.5, 13, 14.5, 16][r - 1];
    const electric = [20, 23, 26, 29, 32][r - 1];
    stats.critDmg = (stats.critDmg ?? 0) + base;
    stats.elementDmg = (stats.elementDmg ?? 0) + electric;
    if (includeConditional) {
      stats.critDmg = (stats.critDmg ?? 0) + perStack * 3;
      notes.push(
        `순결한 희생 ${r}재: 3스택 치명타 피해 +${(base + perStack * 3).toFixed(1)}%, 전기 피해 +${electric}%`,
      );
    } else {
      notes.push(
        `순결한 희생 ${r}재: 치명타 피해 +${base.toFixed(1)}%, 전기 피해 +${electric}%`,
      );
    }
  }

  return { stats, notes };
}
