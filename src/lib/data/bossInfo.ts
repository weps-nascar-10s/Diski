// ZZZ Deadly Assault 보스 기준값.
// 수치는 zzz.nanoka.cc Deadly Assault 보스 화면에서 확인한 값이다.

export interface BossInfo {
  id: string;
  name: string;
  hp: number;
  atk: number;
  defense: number;
  stun: number;
  anomaly: number;
  weakness: string;
  resistance: string;
}

export const BOSS_INFO: BossInfo[] = [
  {
    id: '6904101',
    name: '태양의 잔불・파에톤',
    hp: 166774698,
    atk: 3708,
    defense: 952,
    stun: 19540,
    anomaly: 10,
    weakness: '얼음, 바람',
    resistance: '물리',
  },
  {
    id: '6904001',
    name: '기르타블리르',
    hp: 166501754,
    atk: 4108,
    defense: 952,
    stun: 21037,
    anomaly: 10,
    weakness: '바람',
    resistance: '-',
  },
  {
    id: '6904002',
    name: '태초의 악몽・「창조주」',
    hp: 338335399,
    atk: 4108,
    defense: 476,
    stun: 18236,
    anomaly: 10,
    weakness: '물리',
    resistance: '얼음, 에테르',
  },
  {
    id: '6903401',
    name: '고독한 불협의 노래・베스퍼',
    hp: 264052779,
    atk: 3708,
    defense: 476,
    stun: 19977,
    anomaly: 10,
    weakness: '에테르, 바람',
    resistance: '얼음, 불',
  },
  {
    id: '6902703',
    name: '방황하는 사냥꾼',
    hp: 137873851,
    atk: 4108,
    defense: 1588,
    stun: 16283,
    anomaly: 10,
    weakness: '얼음, 불',
    resistance: '물리',
  },
  {
    id: '6903201',
    name: '미아즈마 핀드・네임리스',
    hp: 170762239,
    atk: 3708,
    defense: 952,
    stun: 16647,
    anomaly: 10,
    weakness: '에테르, 물리',
    resistance: '불',
  },
];
