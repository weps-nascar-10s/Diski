/**
 * 캐릭터 육성 가이드.
 *
 * - 한국어 위키(나무위키)·한국어 정보 사이트에서 통용되는 일반적인 육성 방향을 정리한 참고 자료다.
 * - 디스크 추천은 캐릭터 출시 버전 기준일 수 있으며, 이후 추가된 세트/캐릭터에 따라 최적 조합이 달라질 수 있다.
 * - 세트 효과 수치는 저장하지 않는다. 세트 이름은 카탈로그 표기와 일치시킨다.
 */
import { findCharacterByName, type CharacterCatalogEntry, type CharacterRole } from './catalog';
import { mainStatLabel, substatLabel } from './defs';
import type { MainStatId, SubstatId } from './types';

export interface GuideEntry {
  /** 4세트 추천(대안 포함) */
  sets4: string[];
  /** 2세트 추천(대안 포함) */
  sets2: string[];
  main4: MainStatId[];
  main5: MainStatId[];
  main6: MainStatId[];
  subs: SubstatId[];
  notes: string[];
}

const CRIT_DPS: GuideEntry = {
  sets4: ['딱따구리 일렉트로'],
  sets2: ['불지옥 메탈', '호르몬 펑크'],
  main4: ['critRate', 'critDmg'],
  main5: ['dmgFire', 'atkPct'],
  main6: ['atkPct'],
  subs: ['critRate', 'critDmg', 'atkPct'],
  notes: ['5번은 캐릭터 속성 피해 보너스를 우선합니다.'],
};

const ANOMALY: GuideEntry = {
  sets4: ['자유의 블루스', '카오스 재즈'],
  sets2: ['송곳니 메탈', '딱따구리 일렉트로'],
  main4: ['anomalyMastery'],
  main5: ['dmgPhysical', 'atkPct'],
  main6: ['anomalyProficiencyPct'],
  subs: ['anomalyMastery', 'atkPct', 'critRate'],
  notes: ['이상 마스터리(4번 주옵션·부옵션, 고정 수치)와 이상 장악력%(6번 주옵션)를 구분해 입력하세요.'],
};

const STUN: GuideEntry = {
  sets4: ['쇼크스타 디스코'],
  sets2: ['원시 펑크', '딱따구리 일렉트로'],
  main4: ['atkPct'],
  main5: ['dmgPhysical', 'atkPct'],
  main6: ['impactPct'],
  subs: ['atkPct', 'critRate', 'critDmg'],
  notes: ['6번은 충격력%를 우선합니다. 격파 역할은 충격력이 핵심입니다.'],
};

const SUPPORT: GuideEntry = {
  sets4: ['스윙 재즈'],
  sets2: ['고요 속의 별', '딱따구리 일렉트로'],
  main4: ['atkPct'],
  main5: ['atkPct', 'dmgEther'],
  main6: ['energyRegenPct'],
  subs: ['atkPct', 'critRate', 'critDmg'],
  notes: ['6번 에너지 자동 회복%로 궁극기 회전을 돕는 구성이 일반적입니다.'],
};

const DEFENSE: GuideEntry = {
  sets4: ['원시 펑크'],
  sets2: ['소울 록', '쇼크스타 디스코'],
  main4: ['atkPct', 'defPct'],
  main5: ['dmgPhysical', 'defPct'],
  main6: ['impactPct'],
  subs: ['atkPct', 'hpPct', 'defPct'],
  notes: ['방어 계열은 생존과 충격력 중 팀 역할에 맞춰 선택합니다.'],
};

const FORGE: GuideEntry = {
  sets4: ['별의 비석', '나뭇가지 검의 노래'],
  sets2: ['딱따구리 일렉트로', '복어 일렉트로'],
  main4: ['critRate', 'critDmg'],
  main5: ['atkPct', 'dmgElectric', 'dmgFire'],
  main6: ['atkPct'],
  subs: ['critRate', 'critDmg', 'atkPct'],
  notes: ['단조는 요원 속성·방어력 기반 피해 등 전용 구조가 있어 게임 내 설명과 출시 버전을 함께 확인하세요.'],
};

const RUPTURE: GuideEntry = {
  sets4: ['운규 이야기'],
  sets2: ['빛의 아리아', '딱따구리 일렉트로'],
  main4: ['critRate', 'critDmg'],
  main5: ['atkPct'],
  main6: ['atkPct'],
  subs: ['critRate', 'critDmg', 'atkPct'],
  notes: ['명파는 전용 세트·스탯 구조가 달라 출시 버전 정보를 함께 확인하세요.'],
};

export const ROLE_GUIDES: Record<CharacterRole, GuideEntry> = {
  강공: CRIT_DPS,
  이상: ANOMALY,
  격파: STUN,
  지원: SUPPORT,
  방어: DEFENSE,
  명파: RUPTURE,
  단조: FORGE,
};

type Override = Partial<GuideEntry>;

const CHARACTER_GUIDES: Record<string, Override> = {
  miyabi: {
    sets4: ['나뭇가지 검의 노래'],
    sets2: ['극지 메탈', '딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgIce'],
    main6: ['anomalyProficiencyPct', 'atkPct'],
    subs: ['critRate', 'critDmg', 'atkPct', 'anomalyMastery'],
    notes: ['서리 속성 이상 딜러 — 치명 계열과 이상 장악력을 함께 챙깁니다.'],
  },
  ellen: {
    sets4: ['극지 메탈'],
    sets2: ['딱따구리 일렉트로', '나뭇가지 검의 노래'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgIce'],
    main6: ['atkPct'],
  },
  'zhu-yuan': {
    sets4: ['카오스 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgEther'],
    main6: ['atkPct'],
  },
  harumasa: {
    sets4: ['썬더 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgElectric'],
    main6: ['atkPct'],
  },
  'soldier-11': {
    sets4: ['불지옥 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgFire'],
    main6: ['atkPct'],
  },
  evelyn: {
    sets4: ['딱따구리 일렉트로'],
    sets2: ['불지옥 메탈'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgFire'],
    main6: ['atkPct'],
  },
  hugo: {
    sets4: ['극지 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgIce'],
    main6: ['atkPct'],
  },
  nekomata: {
    sets4: ['송곳니 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgPhysical'],
    main6: ['atkPct'],
  },
  corin: {
    sets4: ['송곳니 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgPhysical'],
    main6: ['atkPct'],
  },
  billy: {
    sets4: ['송곳니 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgPhysical'],
    main6: ['atkPct'],
  },
  anton: {
    sets4: ['썬더 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgElectric'],
    main6: ['atkPct'],
  },
  'zero-anby': {
    sets4: ['썬더 메탈'],
    sets2: ['딱따구리 일렉트로'],
    main4: ['critRate', 'critDmg'],
    main5: ['dmgElectric'],
    main6: ['atkPct'],
  },
  jane: {
    sets4: ['송곳니 메탈'],
    sets2: ['자유의 블루스'],
    main4: ['anomalyMastery'],
    main5: ['dmgPhysical'],
    main6: ['anomalyProficiencyPct'],
    subs: ['anomalyMastery', 'atkPct', 'critRate'],
  },
  yanagi: {
    sets4: ['썬더 메탈'],
    sets2: ['자유의 블루스'],
    main4: ['anomalyMastery'],
    main5: ['dmgElectric'],
    main6: ['anomalyProficiencyPct'],
    subs: ['anomalyMastery', 'atkPct', 'critRate'],
  },
  burnice: {
    sets4: ['불지옥 메탈'],
    sets2: ['자유의 블루스'],
    main4: ['anomalyMastery'],
    main5: ['dmgFire'],
    main6: ['anomalyProficiencyPct'],
    subs: ['anomalyMastery', 'atkPct', 'critRate'],
  },
  grace: {
    sets4: ['썬더 메탈'],
    sets2: ['자유의 블루스'],
    main4: ['anomalyMastery'],
    main5: ['dmgElectric'],
    main6: ['anomalyProficiencyPct'],
  },
  piper: {
    sets4: ['자유의 블루스'],
    sets2: ['송곳니 메탈'],
    main4: ['anomalyMastery'],
    main5: ['dmgPhysical'],
    main6: ['anomalyProficiencyPct'],
  },
  alice: {
    sets4: ['송곳니 메탈'],
    sets2: ['자유의 블루스'],
    main4: ['anomalyMastery'],
    main5: ['dmgPhysical'],
    main6: ['anomalyProficiencyPct'],
  },
  vivian: {
    sets4: ['파에톤의 노래'],
    sets2: ['자유의 블루스'],
    main4: ['anomalyMastery'],
    main5: ['dmgEther'],
    main6: ['anomalyProficiencyPct'],
  },
  caesar: {
    sets4: ['원시 펑크'],
    sets2: ['쇼크스타 디스코'],
    main4: ['atkPct', 'defPct'],
    main5: ['dmgPhysical'],
    main6: ['impactPct'],
    subs: ['atkPct', 'hpPct', 'defPct'],
  },
  lighter: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['불지옥 메탈'],
    main4: ['atkPct'],
    main5: ['dmgFire'],
    main6: ['impactPct'],
    subs: ['atkPct', 'critRate', 'critDmg'],
  },
  koleda: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['불지옥 메탈'],
    main4: ['atkPct'],
    main5: ['dmgFire'],
    main6: ['impactPct'],
  },
  lycaon: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['극지 메탈'],
    main4: ['atkPct'],
    main5: ['dmgIce'],
    main6: ['impactPct'],
  },
  qingyi: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['썬더 메탈'],
    main4: ['atkPct'],
    main5: ['dmgElectric'],
    main6: ['impactPct'],
  },
  trigger: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['썬더 메탈'],
    main4: ['atkPct'],
    main5: ['dmgElectric'],
    main6: ['impactPct'],
  },
  anby: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['썬더 메탈'],
    main4: ['atkPct'],
    main5: ['dmgElectric'],
    main6: ['impactPct'],
  },
  'jufufu': {
    sets4: ['쇼크스타 디스코'],
    sets2: ['불지옥 메탈'],
    main4: ['atkPct'],
    main5: ['dmgFire'],
    main6: ['impactPct'],
  },
  pulchra: {
    sets4: ['쇼크스타 디스코'],
    sets2: ['송곳니 메탈'],
    main4: ['atkPct'],
    main5: ['dmgPhysical'],
    main6: ['impactPct'],
  },
  rina: {
    sets4: ['스윙 재즈'],
    sets2: ['썬더 메탈'],
    main4: ['atkPct'],
    main5: ['dmgElectric'],
    main6: ['energyRegenPct'],
  },
  nicole: {
    sets4: ['스윙 재즈'],
    sets2: ['고요 속의 별'],
    main4: ['atkPct'],
    main5: ['dmgEther'],
    main6: ['energyRegenPct'],
  },
  soukaku: {
    sets4: ['스윙 재즈'],
    sets2: ['극지 메탈'],
    main4: ['atkPct'],
    main5: ['dmgIce'],
    main6: ['energyRegenPct'],
  },
  lucy: {
    sets4: ['스윙 재즈'],
    sets2: ['불지옥 메탈'],
    main4: ['atkPct'],
    main5: ['dmgFire'],
    main6: ['energyRegenPct'],
  },
  astra: {
    sets4: ['고요 속의 별'],
    sets2: ['스윙 재즈'],
    main4: ['atkPct'],
    main5: ['atkPct'],
    main6: ['energyRegenPct'],
  },
  seth: {
    sets4: ['원시 펑크'],
    sets2: ['썬더 메탈'],
    main4: ['atkPct'],
    main5: ['dmgElectric'],
    main6: ['impactPct'],
  },
  ben: {
    sets4: ['원시 펑크'],
    sets2: ['소울 록'],
    main4: ['defPct', 'atkPct'],
    main5: ['dmgFire'],
    main6: ['impactPct'],
  },
  'pan-yinhu': {
    sets4: ['원시 펑크'],
    sets2: ['운규 이야기'],
    main4: ['defPct', 'atkPct'],
    main5: ['dmgPhysical'],
    main6: ['impactPct'],
  },
  yixuan: {
    sets4: ['운규 이야기'],
    sets2: ['빛의 아리아'],
    main4: ['critRate', 'critDmg'],
    main5: ['atkPct'],
    main6: ['atkPct'],
    notes: ['명파 전용 스탯 구조가 있어 게임 내 설명을 함께 확인하세요.'],
  },
};

export interface CharacterGuide {
  character: CharacterCatalogEntry | null;
  role: CharacterRole;
  entry: GuideEntry;
  sourceUrl: string;
  /** 해당 캐릭터 전용으로 정리된 추천인지(아니면 역할 기반 일반 가이드) */
  specific: boolean;
}

export const GUIDE_DISCLAIMER =
  '참고사항: 캐릭터의 출시 버전을 기준으로 제작된 추천일 수도 있습니다. 이후 추가된 세트·캐릭터·밸런스 조정에 따라 최적 조합이 달라질 수 있으니, 실제 게임 정보와 함께 확인하세요.';

export const GUIDE_CHECKLIST = [
  '캐릭터 레벨 60 달성',
  '핵심 스킬(코어 스킬) F 달성',
  '엔진 레벨 60 및 돌파 완료',
  '디스크 4세트 + 2세트 구성',
  '4·5·6번 주옵션과 부옵션 우선순위 확인',
];

export function guideFor(name: string): CharacterGuide {
  const character = findCharacterByName(name) ?? null;
  const role = character?.role ?? '강공';
  const base = ROLE_GUIDES[role];
  const override = character ? CHARACTER_GUIDES[character.id] : undefined;
  const entry: GuideEntry = {
    ...base,
    ...(override ?? {}),
    sets4: override?.sets4 ?? base.sets4,
    sets2: override?.sets2 ?? base.sets2,
    main4: override?.main4 ?? base.main4,
    main5: override?.main5 ?? base.main5,
    main6: override?.main6 ?? base.main6,
    subs: override?.subs ?? base.subs,
    notes: override?.notes ?? base.notes,
  };
  return {
    character,
    role,
    entry,
    specific: Boolean(override),
    sourceUrl: character
      ? `https://namu.wiki/Search?q=${encodeURIComponent(character.name)}`
      : 'https://namu.wiki/w/%EC%A0%A0%EB%A0%88%EC%8A%A4%20%EC%A1%B4%20%EC%A0%9C%EB%A1%9C/%EC%BA%90%EB%A6%AD%ED%84%B0',
  };
}

export const guideSetSummary = (entry: GuideEntry): string =>
  `4세트 ${entry.sets4.join(' / ')} · 2세트 ${entry.sets2.join(' / ')}`;

export const guideMainSummary = (entry: GuideEntry): string =>
  `4번 ${entry.main4.map(mainStatLabel).join(' / ')} · 5번 ${entry.main5.map(mainStatLabel).join(' / ')} · 6번 ${entry.main6
    .map(mainStatLabel)
    .join(' / ')}`;

export const guideSubSummary = (entry: GuideEntry): string => entry.subs.map(substatLabel).join(' · ');
