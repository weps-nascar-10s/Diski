// 강습전 보스 기준값.
// 수치는 Nanoka(zzz.nanoka.cc)에 공개된 Lv.70 강습전 보스 화면에서 확인한 값이다.
// 시즌이 바뀌면 새 보스 값으로 갱신해야 하며, 화면의 방어력 선택은 이 값과 별도로 바꿀 수 있다.

export interface AssaultBossReference {
  id: string;
  name: string;
  hp: number;
  /** 표시용 방어력. 계산은 952.8/476.4 같은 소수 입력도 받는다. */
  defense: number;
  source: string;
}

export const NANOKA_ASSAULT_BOSSES: AssaultBossReference[] = [
  {
    id: '69041-1',
    name: 'Phaethon of the Scorched Horizon',
    hp: 166774698,
    defense: 952,
    source: 'https://zzz.nanoka.cc/boss/69041',
  },
  {
    id: '69040-1',
    name: 'Girtablullu',
    hp: 166501754,
    defense: 952,
    source: 'https://zzz.nanoka.cc/boss/69040',
  },
  {
    id: '69027-1',
    name: 'Primordial Nightmare - The Creator',
    hp: 216746115,
    defense: 476,
    source: 'https://zzz.nanoka.cc/boss/69027',
  },
  {
    id: '69034-1',
    name: 'Discordant Solo - Vesper',
    hp: 264052779,
    defense: 476,
    source: 'https://zzz.nanoka.cc/boss/69034',
  },
  {
    id: '69026-1',
    name: 'Wandering Hunter',
    hp: 137873851,
    defense: 1588,
    source: 'https://zzz.nanoka.cc/boss/69026',
  },
  {
    id: '69032-1',
    name: 'Miasmic Fiend - Unfathomable',
    hp: 170762239,
    defense: 952,
    source: 'https://zzz.nanoka.cc/boss/69032',
  },
];

/** 강습전 계산에 자주 쓰는 방어력. 952.8은 정상, 476.4는 방어력 절반 기준이다. */
export const ASSAULT_DEFENSES = [952.8, 476.4, 1588] as const;
