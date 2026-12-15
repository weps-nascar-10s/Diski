// 캐릭터가 파티원에게 주는 팀 버프(기본 키트 기준).
// value는 시너지 점수에 쓰는 가중치다. stats는 이득을 보는 스탯 묶음이다.

export type BuffGate =
  | { type: 'none' }
  | { type: 'roles'; roles: string[] }
  | { type: 'faction' }
  | { type: 'attribute' }
  | { type: 'or'; gates: BuffGate[] };

export interface PartyBuff {
  name: string;
  kind: 'core' | 'additional';
  gate: BuffGate;
  value: number;
  stats: string[];
  effects?: Partial<Record<import('../types').BuildStatId, number>>;
  note: string;
}

export const PARTY_BUFFS: Record<string, PartyBuff[]> = {
  zhao: [
    { name: '최대 HP +5%', kind: 'core', gate: { type: 'none' }, value: 5, stats: ['hp', 'universal'], note: '에테르 베일: 샘물 활성 중' },
    { name: '공격력 +1000', kind: 'core', gate: { type: 'none' }, value: 8, stats: ['atk', 'universal'], note: '에테르 베일 발동 시' },
    { name: '피해량 +10~40%', kind: 'additional', gate: { type: 'roles', roles: ['강공', '이상', '지원'] }, value: 25, stats: ['universal'], note: '에테르 베일 안에서' },
  ],
  suna: [
    { name: '공격력 +30%(상한 1050)', kind: 'core', gate: { type: 'none' }, value: 18, stats: ['atk', 'universal'], note: '엔젤릭 코드' },
    { name: '공격력 +50', kind: 'core', gate: { type: 'none' }, value: 3, stats: ['atk', 'universal'], note: '에테르 베일: 망상 재현' },
    { name: '스턴 피해 배율 +30%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'faction' }] }, value: 15, stats: ['universal'], note: '에테르 베일 안에서 공격 시' },
  ],
  piper: [
    { name: '피해량 +18%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['이상'] }, { type: 'attribute' }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: '파워 20스택 이상' },
  ],
  astra: [
    { name: '공격력 +35%(상한 1200)', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['atk', 'universal'], note: 'Idyllic Cadenza' },
    { name: '피해량 +20% / 치명타 피해 +25%', kind: 'core', gate: { type: 'none' }, value: 20, stats: ['universal'], note: 'Special/Chain/Ultimate 상태' },
  ],
  rina: [
    { name: '관통률 +25~30%', kind: 'core', gate: { type: 'none' }, value: 12, stats: ['atk', 'crit', 'universal'], note: '드루실라/아나스텔라 공격 시' },
    { name: '쇼크 지속 +3초 / 전기 피해 +10%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 10, stats: ['universal'], note: '쇼크 상태 적 존재' },
  ],
  nicole: [
    { name: '방어력 -20~-40%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['universal'], note: '에너지 필드 적중' },
    { name: '에테르 피해 +25%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: '방어력 감소 적용 시' },
  ],
  soukaku: [
    { name: '공격력 +500~1000', kind: 'core', gate: { type: 'none' }, value: 12, stats: ['atk', 'universal'], note: 'Fly the Flag' },
    { name: '얼음 피해 +20%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: '보텍스 소모 시' },
  ],
  lucy: [
    { name: '공격력 +600(상한)', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['atk', 'universal'], note: 'Cheer On! (EX Special)' },
  ],
  yuzuha: [
    { name: '공격력 +1200(상한) / 피해량 +15%', kind: 'core', gate: { type: 'none' }, value: 20, stats: ['atk', 'universal'], note: 'Tanuki Wish' },
    { name: '이상 축적/이상 피해/무질서 피해 +20%(상한)', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['이상'] }, { type: 'faction' }] }, value: 15, stats: ['anomaly', 'universal'], note: '이상 마스터리 200 이상' },
  ],
  lucia: [
    { name: '최대 HP +5% / 피해량 +20%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['hp', 'universal'], note: 'Ether Veil: Wellspring' },
    { name: 'Sheer Force +900(상한)', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['hp', 'universal'], note: 'Darkbreaker' },
    { name: '치명타 피해 +30%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['명파', '격파'] }] }, value: 15, stats: ['universal'], note: 'Darkbreaker 추가' },
  ],
  caesar: [
    { name: '보호막 공유 / 공격력 +1000', kind: 'core', gate: { type: 'none' }, value: 12, stats: ['atk', 'universal'], note: 'Radiant Aegis' },
    { name: '받는 피해 +25%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공', '격파'] }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: 'AA: 7m 범위' },
  ],
  lycaon: [
    { name: '얼음 저항 -25%', kind: 'core', gate: { type: 'none' }, value: 12, stats: ['universal'], note: 'Metallic Paws' },
    { name: '스턴 피해 배율 +35%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }, { type: 'roles', roles: ['이상'] }] }, value: 15, stats: ['universal'], note: 'AA: 스턴 적 적중' },
  ],
  lighter: [
    { name: '얼음/불 저항 -15%', kind: 'core', gate: { type: 'none' }, value: 12, stats: ['universal'], note: 'Accelerant' },
    { name: '얼음/불 피해 +25~75%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'faction' }] }, value: 20, stats: ['universal'], note: 'Elation' },
  ],
  trigger: [
    { name: '스턴 피해 배율 +35%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['universal'], note: 'Soul-Searching Gaze' },
  ],
  jufufu: [
    { name: '치명타 피해 +20~50%', kind: 'core', gate: { type: 'none' }, value: 18, stats: ['crit', 'universal'], note: 'Tiger’s Roar' },
    { name: '체인/궁극기 피해 +20/+40%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['universal'], note: 'Tiger’s Roar' },
    { name: '최대 데시벨 +1000', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공', '명파'] }] }, value: 8, stats: ['universal'], note: 'AA' },
  ],
  dialyn: [
    { name: '스턴 시간 +2초 / 스턴 피해 배율 +30%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['universal'], note: 'Malicious Complaint' },
    { name: '피해량 +40%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공', '명파'] }] }, value: 18, stats: ['universal'], note: 'Overwhelmingly Positive' },
  ],
  yanagi: [
    { name: '무질서 피해 배율 +250%', kind: 'core', gate: { type: 'none' }, value: 22, stats: ['universal'], note: 'Lunar Eclipse' },
  ],
  miyabi: [
    { name: '서리 축적에 치명타 확률 반영', kind: 'core', gate: { type: 'none' }, value: 10, stats: ['crit', 'anomaly'], note: 'Searing Cold' },
  ],
  grace: [
    { name: '쇼크 피해 +18~36%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: 'AA: EX Special 적중' },
  ],
  burnice: [
    { name: '화상 지속 +3초', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 4, stats: ['universal'], note: 'AA' },
  ],
  'alice': [],
  'anton': [
    { name: '치명타 확률 +10%', kind: 'core', gate: { type: 'none' }, value: 8, stats: ['crit', 'universal'], note: '콤보스킬/궁극기 사용 시' },
  ],
  'aria': [
    { name: '팀 공격력 +50', kind: 'core', gate: { type: 'none' }, value: 8, stats: ['atk', 'universal'], note: 'Ether Veil 발동' },
  ],
  'ban-yak': [],
  'ben': [
    { name: '치명타 확률 +16%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 8, stats: ['crit', 'universal'], note: '실드 유지 시' },
  ],
  'billy': [],
  'claret': [
    { name: 'Laceration 피해 +25%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['격파'] }, { type: 'roles', roles: ['명파'] }, { type: 'attribute' }] }, value: 15, stats: ['universal'], note: 'Remnant Edge' },
  ],
  'corin': [],
  'ellen': [],
  'evelyn': [],
  'harumasa': [],
  'hugo': [],
  'idhari': [],
  'jane': [],
  'kafka': [
    { name: 'Disorder 피해 크리티컬', kind: 'core', gate: { type: 'none' }, value: 10, stats: ['universal'], note: '코어 패시브' },
  ],
  'koleda': [
    { name: '콤보스킬 피해량 +35%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: '그로기 후' },
  ],
  'manato': [],
  'nangong-wu': [
    { name: '팀 피해량 +25%', kind: 'core', gate: { type: 'none' }, value: 12, stats: ['universal'], note: 'Charged Basic/EX 적중' },
  ],
  'nekomata': [],
  'norma': [
    { name: '스턴 피해 배율 +30%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'roles', roles: ['명파'] }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: 'Tech Divide' },
    { name: '팀 피해량 +20%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'roles', roles: ['명파'] }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: 'En-Nah Barrage' },
  ],
  'orphie': [
    { name: '추가 공격 피해량 방어력 무시 +25%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['격파'] }, { type: 'roles', roles: ['지원'] }] }, value: 12, stats: ['universal'], note: 'Focus 멤버 추가 공격' },
  ],
  'pan-yinhu': [
    { name: '팀 피해량 +20%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['명파'] }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: '절기 효과' },
  ],
  'phoenix': [
    { name: '이상 피해 치명타 피해 +15%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['이상'] }, { type: 'faction' }] }, value: 10, stats: ['universal'], note: 'Krampus Ace' },
  ],
  'promia': [
    { name: '팀 Abloom 피해 +0.35%/ mastery', kind: 'core', gate: { type: 'none' }, value: 8, stats: ['universal'], note: 'Anomaly Mastery 150 초과' },
  ],
  'pulchra': [
    { name: '추가 공격 피해량 +30%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'faction' }, { type: 'roles', roles: ['명파'] }] }, value: 12, stats: ['universal'], note: '囚縛 효과' },
  ],
  'pyrois': [],
  'qingyi': [
    { name: '스턴 피해 배율 +80%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['universal'], note: 'Subjugation 20스택' },
  ],
  'remiel': [
    { name: '팀 공격력 +1600', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['이상'] }, { type: 'faction' }] }, value: 20, stats: ['atk', 'universal'], note: '3 이상 캐릭터 시' },
    { name: '이상 축적 효율 +15%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['이상'] }, { type: 'faction' }] }, value: 10, stats: ['anomaly', 'universal'], note: 'Prismatic' },
  ],
  'robin': [
    { name: '팀 피해량 +20%', kind: 'core', gate: { type: 'none' }, value: 15, stats: ['universal'], note: 'Harmonic Shield 획득 시' },
    { name: '스턴 캐릭터 공격력 +800', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['격파'] }, { type: 'roles', roles: ['명파'] }] }, value: 15, stats: ['atk', 'universal'], note: '추가 능력' },
  ],
  'roxy': [
    { name: '스턴 피해 배율 +30% / 스턴 지속 +2초', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'roles', roles: ['명파'] }] }, value: 15, stats: ['universal'], note: '추가 능력' },
  ],
  'secillia': [
    { name: '팀 공격력 +400~1600', kind: 'core', gate: { type: 'none' }, value: 20, stats: ['atk', 'universal'], note: '코어 패시브' },
    { name: '스턴 피해 배율 +30%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'roles', roles: ['격파'] }, { type: 'faction' }] }, value: 12, stats: ['universal'], note: 'EX Special 적중' },
    { name: '팀 피해량 +15%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['강공'] }, { type: 'roles', roles: ['격파'] }, { type: 'faction' }] }, value: 10, stats: ['universal'], note: 'Cleanse 발동' },
  ],
  'seed': [],
  'seth': [
    { name: '상태 이상 축적 저항 -20%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'attribute' }, { type: 'faction' }] }, value: 8, stats: ['anomaly', 'universal'], note: '추가 능력' },
  ],
  'severian': [],
  'sicia': [],
  'sigrid': [],
  'soldier-11': [],
  'sunbringer': [
    { name: 'Laceration 피해 +25%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['격파'] }, { type: 'roles', roles: ['방어'] }, { type: 'roles', roles: ['명파'] }] }, value: 15, stats: ['universal'], note: 'All Wishes United' },
  ],
  'vivian': [
    { name: '침식/혼돈 피해 +12%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['이상'] }, { type: 'attribute' }] }, value: 8, stats: ['universal'], note: '추가 능력' },
  ],
  'ye-shining': [],
  'yixuan': [],
  'zero-anby': [
    { name: '추가 공격 피해량 +25%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['격파'] }, { type: 'roles', roles: ['지원'] }] }, value: 12, stats: ['universal'], note: '은성 표식 적' },
  ],
  'zhu-yuan': [
    { name: '치명타 확률 +30%', kind: 'additional', gate: { type: 'or', gates: [{ type: 'roles', roles: ['지원'] }, { type: 'faction' }] }, value: 12, stats: ['crit', 'universal'], note: '체인/궁극기 사용 시' },
  ],
  'anby': [],
  'belina': [],
  'starlight-billy': [],
};
