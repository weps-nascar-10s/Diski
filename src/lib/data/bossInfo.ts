// ZZZ Deadly Assault 보스 기준값.
// 수치는 zzz.nanoka.cc Deadly Assault 보스 화면에서 확인한 값이다.
// 전체 보스 목록은 https://zzz.nanoka.cc/boss 에서 확인할 수 있다.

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
    id: '6903402',
    name: '알 수 없는 부패 복합체',
    hp: 194023275,
    atk: 3423,
    defense: 952,
    stun: 16894,
    anomaly: 10,
    weakness: '전기, 에테르',
    resistance: '-',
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
  {
    id: '6902602',
    name: '예 시위안・노예',
    hp: 179451809,
    atk: 4108,
    defense: 952,
    stun: 14068,
    anomaly: 10,
    weakness: '얼음, 물리, 바람',
    resistance: '전기',
  },
  {
    id: '6902603',
    name: '희생・브링거',
    hp: 170693326,
    atk: 4935,
    defense: 952,
    stun: 16647,
    anomaly: 10,
    weakness: '얼음',
    resistance: '물리',
  },
  {
    id: '6900501',
    name: '악명 높은・폼페이',
    hp: 70074102,
    atk: 4935,
    defense: 952,
    stun: 16647,
    anomaly: 0,
    weakness: '불',
    resistance: '전기',
  },
  {
    id: '6900503',
    name: '데드 엔드・부처',
    hp: 71640643,
    atk: 3668,
    defense: 952,
    stun: 14078,
    anomaly: 0,
    weakness: '얼음, 에테르',
    resistance: '-',
  },
];
