/**
 * 캐릭터별 디스크 세트 추천 (시스템 자동 설정).
 *
 * - 커뮤니티/가이드 사이트의 4+2 세트 추천을 사람이 읽고 정리한 정적 데이터다.
 * - 세트 효과 수치가 아니라 "어떤 세트를 먼저 검토할지"만 담는다.
 * - 패치로 추천이 바뀔 수 있으므로 각 항목에 확인일과 출처를 표시한다.
 */

export const RECOMMEND_CHECKED_AT = '2026-12';

export interface SetBuild {
  /** 4세트 */
  four: string;
  /** 2세트 (없으면 4세트만) */
  two?: string;
  /** 왜 이 조합인지 한 줄 설명 */
  note: string;
  /** 출처 이름 */
  source: string;
  /** 출처 링크 */
  sourceUrl: string;
}

export interface CharacterRecommendation {
  /** catalog.ts의 캐릭터 id */
  id: string;
  name: string;
  element: string;
  role: string;
  builds: SetBuild[];
}

const PRYDWEN = 'Prydwen 빌드 가이드';
const prydwen = (slug: string) => `https://www.prydwen.gg/zenless/characters/${slug}`;

export const RECOMMENDATIONS: CharacterRecommendation[] = [
  {
    id: 'miyabi',
    name: '호시미 미야비',
    element: '서리',
    role: '이상',
    builds: [
      {
        four: '나뭇가지 검의 노래',
        two: '딱따구리 일렉트로',
        note: '서리 이상 피해와 치명타를 함께 올리는 표준 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('miyabi'),
      },
      {
        four: '나뭇가지 검의 노래',
        two: '극지 메탈',
        note: '얼음/서리 피해 비중이 높을 때 2세트 대안입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('miyabi'),
      },
    ],
  },
  {
    id: 'ellen',
    name: '엘렌 조',
    element: '얼음',
    role: '강공',
    builds: [
      {
        four: '딱따구리 일렉트로',
        two: '극지 메탈',
        note: '치명타 위주 강공의 기본 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('ellen'),
      },
      {
        four: '극지 메탈',
        two: '딱따구리 일렉트로',
        note: '얼음 피해 비중이 높은 파티에서 4세트 대안입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('ellen'),
      },
    ],
  },
  {
    id: 'zhu-yuan',
    name: '주연',
    element: '에테르',
    role: '강공',
    builds: [
      {
        four: '카오스 메탈',
        two: '딱따구리 일렉트로',
        note: '에테르 피해와 치명타를 동시에 노리는 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('zhu-yuan'),
      },
    ],
  },
  {
    id: 'jane',
    name: '제인 도',
    element: '물리',
    role: '이상',
    builds: [
      {
        four: '송곳니 메탈',
        two: '자유의 블루스',
        note: '물리 이상 피해와 이상 축적을 함께 올립니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('jane-doe'),
      },
    ],
  },
  {
    id: 'yanagi',
    name: '츠키시로 야나기',
    element: '전기',
    role: '이상',
    builds: [
      {
        four: '자유의 블루스',
        two: '썬더 메탈',
        note: '이상 피해를 우선하고 전기 피해를 보완합니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('yanagi'),
      },
    ],
  },
  {
    id: 'burnice',
    name: '버니스 화이트',
    element: '불',
    role: '이상',
    builds: [
      {
        four: '카오스 재즈',
        two: '자유의 블루스',
        note: '불 이상 피해와 이상 축적을 함께 올리는 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('burnice'),
      },
    ],
  },
  {
    id: 'caesar',
    name: '카이사르 킹',
    element: '물리',
    role: '방어',
    builds: [
      {
        four: '원시 펑크',
        two: '쇼크스타 디스코',
        note: '보호막과 파티 지원에 맞춘 방어형 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('caesar'),
      },
    ],
  },
  {
    id: 'qingyi',
    name: '청의',
    element: '전기',
    role: '격파',
    builds: [
      {
        four: '쇼크스타 디스코',
        two: '스윙 재즈',
        note: '그로기와 충격력을 올리는 격파 표준 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('qingyi'),
      },
    ],
  },
  {
    id: 'lycaon',
    name: '본 리카온',
    element: '얼음',
    role: '격파',
    builds: [
      {
        four: '쇼크스타 디스코',
        two: '스윙 재즈',
        note: '그로기 배율과 에너지 회복을 함께 챙깁니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('lycaon'),
      },
    ],
  },
  {
    id: 'harumasa',
    name: '아사바 하루마사',
    element: '전기',
    role: '강공',
    builds: [
      {
        four: '썬더 메탈',
        two: '딱따구리 일렉트로',
        note: '전기 피해와 치명타를 함께 올립니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('harumasa'),
      },
    ],
  },
  {
    id: 'astra',
    name: '아스트라',
    element: '에테르',
    role: '지원',
    builds: [
      {
        four: '고요 속의 별',
        two: '스윙 재즈',
        note: '파티 공격 지원과 에너지 회복을 우선합니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('astra-yao'),
      },
    ],
  },
  {
    id: 'evelyn',
    name: '이블린 슈발리에',
    element: '불',
    role: '강공',
    builds: [
      {
        four: '불지옥 메탈',
        two: '딱따구리 일렉트로',
        note: '불 피해와 치명타를 함께 올리는 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('evelyn'),
      },
    ],
  },
  {
    id: 'soldier-11',
    name: '「11호」',
    element: '불',
    role: '강공',
    builds: [
      {
        four: '불지옥 메탈',
        two: '딱따구리 일렉트로',
        note: '불 속성 강공의 기본 조합입니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('soldier-11'),
      },
    ],
  },
  {
    id: 'grace',
    name: '그레이스 하워드',
    element: '전기',
    role: '이상',
    builds: [
      {
        four: '자유의 블루스',
        two: '썬더 메탈',
        note: '전기 이상 피해와 이상 축적을 올립니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('grace'),
      },
    ],
  },
  {
    id: 'nekomata',
    name: '네코미야 마나',
    element: '물리',
    role: '강공',
    builds: [
      {
        four: '송곳니 메탈',
        two: '딱따구리 일렉트로',
        note: '물리 피해와 치명타를 함께 올립니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('nekomata'),
      },
    ],
  },
  {
    id: 'alice',
    name: '앨리스 타임필드',
    element: '물리',
    role: '이상',
    builds: [
      {
        four: '송곳니 메탈',
        two: '자유의 블루스',
        note: '물리 이상 피해와 이상 축적을 함께 올립니다.',
        source: PRYDWEN,
        sourceUrl: prydwen('alice'),
      },
    ],
  },
];

export const ELEMENT_COLOR: Record<string, string> = {
  물리: '#d8b36a',
  불: '#ff7043',
  얼음: '#6fd3ff',
  서리: '#9f8cff',
  전기: '#5b8bff',
  에테르: '#c06bff',
  현묵: '#7fd1b9',
  바람: '#66d9a8',
  루멘: '#ffe082',
  요원: '#b0bec5',
};

export function findRecommendation(idOrName: string): CharacterRecommendation | undefined {
  const q = idOrName.trim().toLowerCase();
  return RECOMMENDATIONS.find(
    (r) => r.id === q || r.name.toLowerCase() === q || r.name.replace(/\s/g, '').includes(q.replace(/\s/g, '')),
  );
}
