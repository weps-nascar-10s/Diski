import type { BaseStats } from './types';
import type { DiscElement, DiscSetStats } from './data/discSetEffects';

export interface DiscSetApplied {
  base: BaseStats;
  dmgPct: number;
  normalDmgPct: number;
  dazePct: number;
  shieldPct: number;
  elementalDmg: Partial<Record<DiscElement, number>>;
}

/**
 * 세트 효과의 기본 스탯을 기본 수치에 적용한다.
 * - 치확·치피·관통률·이상 마스터리처럼 고정 수치는 그대로 더한다.
 * - 공격력·HP·방어력·충격력·에너지 회복처럼 비율인 수치는 기본 수치에 퍼센트를 곱해 더한다.
 */
export function applyDiscSetStats(base: BaseStats, stats: DiscSetStats): DiscSetApplied {
  const next: BaseStats = { ...base };

  next.critRate = (next.critRate ?? 0) + (stats.critRate ?? 0);
  next.critDmg = (next.critDmg ?? 0) + (stats.critDmg ?? 0);
  next.penRate = (next.penRate ?? 0) + (stats.penRate ?? 0);
  next.anomalyMastery = (next.anomalyMastery ?? 0) + (stats.anomalyMastery ?? 0);
  next.anomalyMastery =
    (next.anomalyMastery ?? 0) + ((base.anomalyMastery ?? 0) * (stats.anomalyMasteryPct ?? 0)) / 100;

  next.atk = Math.round((base.atk ?? 0) * (1 + (stats.atkPct ?? 0) / 100));
  next.hp = Math.round((base.hp ?? 0) * (1 + (stats.hpPct ?? 0) / 100));
  next.def = Math.round((base.def ?? 0) * (1 + (stats.defPct ?? 0) / 100));
  next.impact = Math.round((base.impact ?? 0) * (1 + (stats.impactPct ?? 0) / 100));
  next.energyRegen = (base.energyRegen ?? 0) * (1 + (stats.energyRegenPct ?? 0) / 100);

  return {
    base: next,
    dmgPct: stats.dmgPct ?? 0,
    normalDmgPct: stats.normalDmgPct ?? 0,
    dazePct: stats.dazePct ?? 0,
    shieldPct: stats.shieldPct ?? 0,
    elementalDmg: stats.elementalDmg ?? {},
  };
}
