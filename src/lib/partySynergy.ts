// 파티 시너지 점수 계산.
// 추가 능력 발동, 역할 구성, 속성/진영 겹침, 피해 지수를 합산해 0~100 점수를 만든다.

import { characterById } from './account';
import { damageForBuild, isDealerRole, roleOfPreset } from './diskCompare';
import { PARTY_BUFFS, type BuffGate } from './data/partyBuffs';
import { scalingOf } from './data/characterScaling';
import type { Account, AccountPreset } from './account';
import type { PresetBuild, BuildStatId } from './types';
import type { PresetBuff } from './types';

export interface SynergyMember {
  preset: AccountPreset | null;
  characterName: string;
  role: string;
  additionalAbility: boolean;
  active: boolean;
  reason: string;
  damageRaw: number;
}

export interface SynergyResult {
  score: number;
  abilityScore: number;
  buffScore: number;
  overlapScore: number;
  roleScore: number;
  damageScore: number;
  activeCount: number;
  members: SynergyMember[];
  notes: string[];
}

const ATTRIBUTE_BASE: Record<string, string> = {
  '서리': '얼음',
};

function baseAttr(element: string): string {
  return ATTRIBUTE_BASE[element] ?? element;
}

function gateMet(gate: BuffGate, providerId: string, all: (AccountPreset | null)[]): boolean {
  const pc = characterById(providerId);
  const others = all
    .filter((p): p is AccountPreset => !!p && p.characterId !== providerId)
    .map((p) => characterById(p.characterId))
    .filter((c): c is NonNullable<typeof c> => !!c);
  if (gate.type === 'none') return true;
  if (gate.type === 'roles') return others.some((c) => gate.roles.includes(c.role));
  if (gate.type === 'faction') return !!pc && others.some((c) => c.faction === pc.faction);
  if (gate.type === 'attribute') return !!pc && others.some((c) => baseAttr(c.element) === baseAttr(pc.element));
  if (gate.type === 'or') return gate.gates.some((g) => gateMet(g, providerId, all));
  return false;
}

// 추가 능력이 특정 역할을 요구하는 캐릭터 예외.
const ROLE_REQUIREMENT: Record<string, string> = {
  'qingyi': '강공',
  'zhu-yuan': '지원',
  'jane': '강공',
};

function isActive(memberPreset: AccountPreset | null, all: (AccountPreset | null)[]): boolean {
  if (!memberPreset) return false;
  const ch = characterById(memberPreset.characterId);
  if (!ch) return false;
  const others = all.filter((p) => p && p.id !== memberPreset.id) as AccountPreset[];
  const req = ROLE_REQUIREMENT[memberPreset.characterId];
  if (req) {
    return others.some((p) => characterById(p.characterId)?.role === req);
  }
  const myFaction = ch.faction;
  const myAttr = baseAttr(ch.element);
  return others.some((p) => {
    const oc = characterById(p.characterId);
    if (!oc) return false;
    return oc.faction === myFaction || baseAttr(oc.element) === myAttr;
  });
}

export function computeSynergy(account: Account, presets: (AccountPreset | null)[]): SynergyResult {
  const members: SynergyMember[] = presets.map((preset) => {
    const ch = preset ? characterById(preset.characterId) : null;
    const role = ch?.role ?? '';
    const build = preset?.build ?? null;
    const damage = build && isDealerRole(role) ? damageForBuild(build, role)?.raw ?? 0 : 0;
    return {
      preset,
      characterName: ch?.name ?? '빈 슬롯',
      role,
      additionalAbility: !!build?.additionalAbility,
      active: false,
      reason: '',
      damageRaw: damage,
    };
  });

  const activeFlags = members.map((m, i) => {
    const preset = m.preset;
    if (!preset) return false;
    const flag = isActive(preset, presets);
    members[i].active = flag;
    members[i].reason = flag ? '추가 능력 발동' : '추가 능력 미발동';
    return flag;
  });

  const activeCount = activeFlags.filter(Boolean).length;
  const abilityScore = Math.round((activeCount / 3) * 20);

  const hasBuffs = presets.some((p) => !!p && (PARTY_BUFFS[p.characterId] ?? []).length > 0);
  // 받을 수 있는 팀 버프 점수. 버프를 받는 파티원이 실제로 이득을 보는지 확인한다.
  let buffPoints = 0;
  const memberCount = presets.filter(Boolean).length;
  const scalingMap = new Map<string, string[]>();
  for (const p of presets) {
    if (!p) continue;
    const ch = characterById(p.characterId);
    scalingMap.set(p.characterId, scalingOf(p.characterId, ch?.role));
  }
  for (const preset of presets) {
    if (!preset) continue;
    let buffs = PARTY_BUFFS[preset.characterId] ?? [];
    const ch = characterById(preset.characterId);
    if (buffs.length === 0 && (ch?.role === '지원' || ch?.role === '방어')) {
      buffs = [{ name: '지원 버프', kind: 'core', gate: { type: 'none' }, value: 8, stats: ['universal'], note: '역할 기반 추정' }];
    }
    for (const buff of buffs) {
      if (buff.kind === 'additional' && !gateMet(buff.gate, preset.characterId, presets)) continue;
      if (memberCount < 2) continue;
      // 이 버프를 받는 다른 파티원 중 이득을 보는 사람이 있는지 확인한다.
      const beneficiaryList = presets.filter(
        (p): p is AccountPreset =>
          !!p &&
          p.characterId !== preset.characterId &&
          (buff.stats.includes('universal') ||
            (scalingMap.get(p.characterId) ?? []).some((s) => buff.stats.includes(s))),
      );
      const beneficiaries = beneficiaryList.length;
      // 효과가 정의된 버프는 현재 스탯 기준으로 피해 변화를 다시 계산한다.
      if (buff.effects && Object.keys(buff.effects).length > 0 && beneficiaries > 0) {
        const effectBuffs: PresetBuff[] = Object.entries(buff.effects).map(([stat, value], idx) => ({
          id: `party-${preset.characterId}-${idx}`,
          label: buff.name,
          stat: stat as BuildStatId,
          value: value as number,
        }));
        let impact = 0;
        for (const bp of beneficiaryList) {
          const role = characterById(bp.characterId)?.role ?? '';
          const baseline = damageForBuild(bp.build, role);
          if (!baseline) continue;
          const modifiedBuild: PresetBuild = {
            ...bp.build,
            buffs: [...(bp.build.buffs ?? []), ...effectBuffs],
          };
          const modified = damageForBuild(modifiedBuild, role);
          if (!modified || baseline.raw <= 0) {
            impact += buff.value;
            continue;
          }
          const gainPct = ((modified.raw - baseline.raw) / baseline.raw) * 100;
          impact += Math.min(buff.value * 2, Math.max(0, Math.round(gainPct)));
        }
        buffPoints += impact > 0 ? impact : Math.round(buff.value * 0.3);
      } else if (beneficiaries === 0) {
        buffPoints += Math.round(buff.value * 0.3);
      } else {
        buffPoints += buff.value;
      }
    }
  }
  const buffProviderCount = presets.filter((p) => !!p && (PARTY_BUFFS[p.characterId] ?? []).length > 0).length;
  const buffCap = hasBuffs ? (buffProviderCount >= 2 ? 32 : 30) : 12;
  const buffScore = Math.min(buffCap, buffPoints);

  // 속성/진영 겹침 점수.
  let overlapPairs = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const a = presets[i] ? characterById(presets[i]!.characterId) : null;
      const b = presets[j] ? characterById(presets[j]!.characterId) : null;
      if (!a || !b) continue;
      if (a.faction === b.faction || baseAttr(a.element) === baseAttr(b.element)) {
        overlapPairs += 1;
      }
    }
  }
  const overlapScore = Math.round((overlapPairs / 3) * 15);

  // 역할 구성 점수.
  const roles = members.map((m) => m.role);
  const hasDealer = roles.some((r) => ['강공', '명파', '이상', '단조'].includes(r));
  const hasStun = roles.some((r) => r === '격파');
  const hasSupport = roles.some((r) => r === '지원' || r === '방어');
  const dealerCount = roles.filter((r) => ['강공', '명파', '이상', '단조'].includes(r)).length;
  const stunCount = roles.filter((r) => r === '격파').length;
  const supportCount = roles.filter((r) => r === '지원' || r === '방어').length;
  let rolePoints = 15;
  if (dealerCount === 0) rolePoints -= 8;
  else if (dealerCount >= 3) rolePoints -= 8;
  else if (dealerCount === 2) rolePoints -= 3;
  if (stunCount === 0) rolePoints -= 4;
  if (supportCount === 0) rolePoints -= 4;
  if (dealerCount === 1 && stunCount === 1 && supportCount === 1) rolePoints = 15;
  const roleScore = Math.max(0, Math.min(15, rolePoints));

  // 피해 지수 점수. 딜러가 여러 명이면 중복 기여를 줄인다.
  const dealerDamages = members
    .filter((m) => m.damageRaw > 0)
    .map((m) => m.damageRaw)
    .sort((a, b) => b - a);
  // 딜러 수에 따라 중복 기여 가중치를 자동 조정한다.
  const weights = dealerDamages.length <= 1 ? [1] : dealerDamages.length === 2 ? [1, 0.6] : [1, 0.5, 0.25];
  const weightedDamage = dealerDamages.reduce((sum, d, i) => sum + d * (weights[i] ?? 0.15), 0);
  const damageCap = hasBuffs ? (dealerDamages.length >= 2 ? 18 : 20) : 30;
  const damageScore = Math.round(damageCap * (1 - Math.exp(-weightedDamage / 2_000_000)));

  const score = Math.max(0, Math.min(100, abilityScore + buffScore + overlapScore + roleScore + damageScore));

  const notes: string[] = [];
  notes.push(`추가 능력 ${activeCount}/3 발동`);
  if (buffScore > 0) notes.push(`받을 수 있는 팀 버프 ${buffScore}점`);
  if (overlapPairs > 0) notes.push(`속성/진영 겹침 ${overlapPairs}쌍`);
  if (hasDealer && hasStun && hasSupport) notes.push('역할 구성 양호 (딜러·격파·지원)');
  if (weightedDamage > 0) notes.push(`피해 지수 합 ${Math.round(weightedDamage).toLocaleString('ko-KR')}`);

  return { score, abilityScore, buffScore, overlapScore, roleScore, damageScore, activeCount, members, notes };
}
