/**
 * 캐릭터별 디스크 세트 추천 (시스템 자동 설정, 전종 65명).
 */

export const RECOMMEND_CHECKED_AT = '2026-12';

export interface SetBuild {
  four: string;
  two?: string;
  note: string;
  source: string;
  sourceUrl: string;
}

export interface CharacterRecommendation {
  id: string;
  name: string;
  element: string;
  role: string;
  builds: SetBuild[];
}

export const RECOMMENDATIONS: CharacterRecommendation[] = [
  {
    id: 'sunbringer',
    name: '태양을 가져온 자',
    element: '제네시스 플레어',
    role: '단조',
    builds: [
      {
        four: '별의 비석',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/sunbringer/build',
      },
    ],
  },
  {
    id: 'kafka',
    name: '카프카',
    element: '전기',
    role: '이상',
    builds: [
      {
        four: '자유의 블루스',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/kafka/build',
      },
    ],
  },
  {
    id: 'robin',
    name: '로빈',
    element: '에테르',
    role: '방어',
    builds: [
      {
        four: '이상한 나라의 눈토끼',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/robin/build',
      },
    ],
  },
  {
    id: 'severian',
    name: '세베리안',
    element: '바람',
    role: '강공',
    builds: [
      {
        four: 'Dawn&#x27;s Bloom',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/severian/build',
      },
    ],
  },
  {
    id: 'phoenix',
    name: '피닉스',
    element: '불',
    role: '이상',
    builds: [
      {
        four: '자유의 블루스',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/phoenix/build',
      },
    ],
  },
  {
    id: 'roxy',
    name: '록시',
    element: '바람',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/roxy/build',
      },
    ],
  },
  {
    id: 'claret',
    name: '클라렛',
    element: '전기',
    role: '단조',
    builds: [
      {
        four: '가시 돋친 장미',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/claret/build',
      },
    ],
  },
  {
    id: 'remielle',
    name: '레미엘',
    element: '루멘',
    role: '이상',
    builds: [
      {
        four: '깃털에 얽힌 맹세',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/remielle/build',
      },
    ],
  },
  {
    id: 'sigrid',
    name: '시그리드',
    element: '얼음',
    role: '강공',
    builds: [
      {
        four: '호르몬 펑크',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/sigrid/build',
      },
    ],
  },
  {
    id: 'velina',
    name: '벨리나',
    element: '바람',
    role: '이상',
    builds: [
      {
        four: '울부짖는 살롱',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/velina/build',
      },
    ],
  },
  {
    id: 'aria',
    name: '아리아',
    element: '에테르',
    role: '이상',
    builds: [
      {
        four: 'Phaethon&#x27;s Melody',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/aria/build',
      },
    ],
  },
  {
    id: 'pyrois',
    name: '피로이스',
    element: '에테르',
    role: '강공',
    builds: [
      {
        four: '새벽녘 여행기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/pyrois/build',
      },
    ],
  },
  {
    id: 'norma',
    name: '노르마',
    element: '불',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/norma/build',
      },
    ],
  },
  {
    id: 'zhuyuan',
    name: '주연',
    element: '에테르',
    role: '강공',
    builds: [
      {
        four: '카오스 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/zhuyuan/build',
      },
    ],
  },
  {
    id: 'ellen',
    name: '엘렌',
    element: '얼음',
    role: '강공',
    builds: [
      {
        four: '복어 일렉트로',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/ellen/build',
      },
    ],
  },
  {
    id: 'miyabi',
    name: '미야비',
    element: '서리',
    role: '이상',
    builds: [
      {
        four: 'Branch &amp; Blade Song',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/miyabi/build',
      },
    ],
  },
  {
    id: 'yanagi',
    name: '야나기',
    element: '전기',
    role: '이상',
    builds: [
      {
        four: '카오스 재즈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/yanagi/build',
      },
    ],
  },
  {
    id: 'evelyn',
    name: '이블린',
    element: '불',
    role: '강공',
    builds: [
      {
        four: '호르몬 펑크',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/evelyn/build',
      },
    ],
  },
  {
    id: 'lighter',
    name: '라이터',
    element: '불',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/lighter/build',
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
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/qingyi/build',
      },
    ],
  },
  {
    id: 'lycaon',
    name: '리카온',
    element: '얼음',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/lycaon/build',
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
        four: '복어 일렉트로',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/soldier-11/build',
      },
    ],
  },
  {
    id: 'jane',
    name: '제인',
    element: '물리',
    role: '이상',
    builds: [
      {
        four: '송곳니 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/jane/build',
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
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/astra/build',
      },
    ],
  },
  {
    id: 'rina',
    name: '리나',
    element: '전기',
    role: '지원',
    builds: [
      {
        four: '달빛 기사의 칭송',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/rina/build',
      },
    ],
  },
  {
    id: 'vivian',
    name: '비비안',
    element: '에테르',
    role: '이상',
    builds: [
      {
        four: 'Phaethon&#x27;s Melody',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/vivian/build',
      },
    ],
  },
  {
    id: 'trigger',
    name: '「트리거」',
    element: '전기',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/trigger/build',
      },
    ],
  },
  {
    id: 'ss-anby',
    name: '0호·엔비',
    element: '전기',
    role: '강공',
    builds: [
      {
        four: '그림자처럼 함께',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/ss-anby/build',
      },
    ],
  },
  {
    id: 'harumasa',
    name: '하루마사',
    element: '전기',
    role: '강공',
    builds: [
      {
        four: '썬더 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/harumasa/build',
      },
    ],
  },
  {
    id: 'cissia',
    name: '시시아',
    element: '전기',
    role: '강공',
    builds: [
      {
        four: '고요 속의 별',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/cissia/build',
      },
    ],
  },
  {
    id: 'promeia',
    name: '프로미아',
    element: '얼음',
    role: '이상',
    builds: [
      {
        four: '수감자 수기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/promeia/build',
      },
    ],
  },
  {
    id: 'dialyn',
    name: '다이아린',
    element: '물리',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/dialyn/build',
      },
    ],
  },
  {
    id: 'ju-fufu',
    name: '귤복복',
    element: '불',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/ju-fufu/build',
      },
    ],
  },
  {
    id: 'manato',
    name: '마나토',
    element: '불',
    role: '명파',
    builds: [
      {
        four: '운규 이야기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/manato/build',
      },
    ],
  },
  {
    id: 'orphie',
    name: '오피&「도깨비불」',
    element: '불',
    role: '강공',
    builds: [
      {
        four: '그림자처럼 함께',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/orphie/build',
      },
    ],
  },
  {
    id: 'sunna',
    name: '수나',
    element: '물리',
    role: '지원',
    builds: [
      {
        four: '달빛 기사의 칭송',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/sunna/build',
      },
    ],
  },
  {
    id: 'hugo',
    name: '휴고',
    element: '얼음',
    role: '강공',
    builds: [
      {
        four: '호르몬 펑크',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/hugo/build',
      },
    ],
  },
  {
    id: 'cesar',
    name: '카이사르',
    element: '물리',
    role: '방어',
    builds: [
      {
        four: '고요 속의 별',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/cesar/build',
      },
    ],
  },
  {
    id: 'lucia',
    name: '루시아',
    element: '에테르',
    role: '지원',
    builds: [
      {
        four: '달빛 기사의 칭송',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/lucia/build',
      },
    ],
  },
  {
    id: 'nangong-yu',
    name: '남궁우',
    element: '에테르',
    role: '격파',
    builds: [
      {
        four: 'Phaethon&#x27;s Melody',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/nangong-yu/build',
      },
    ],
  },
  {
    id: 'ye-shunguang',
    name: '엽빛나',
    element: '서슬',
    role: '강공',
    builds: [
      {
        four: '물빛 노랫소리',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/ye-shunguang/build',
      },
    ],
  },
  {
    id: 'banyue',
    name: '반악',
    element: '불',
    role: '명파',
    builds: [
      {
        four: '운규 이야기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/banyue/build',
      },
    ],
  },
  {
    id: 'yidhari',
    name: '이드하리',
    element: '얼음',
    role: '명파',
    builds: [
      {
        four: '운규 이야기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/yidhari/build',
      },
    ],
  },
  {
    id: 'yi-xuan',
    name: '의현',
    element: '현묵',
    role: '명파',
    builds: [
      {
        four: '운규 이야기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/yi-xuan/build',
      },
    ],
  },
  {
    id: 'zhao',
    name: '자오',
    element: '얼음',
    role: '방어',
    builds: [
      {
        four: '이상한 나라의 눈토끼',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/zhao/build',
      },
    ],
  },
  {
    id: 'starlight-billy',
    name: '빌리',
    element: '물리',
    role: '강공',
    builds: [
      {
        four: '운규 이야기',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/starlight-billy/build',
      },
    ],
  },
  {
    id: 'nicole',
    name: '니콜',
    element: '에테르',
    role: '지원',
    builds: [
      {
        four: '달빛 기사의 칭송',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/nicole/build',
      },
    ],
  },
  {
    id: 'soukaku',
    name: '소우카쿠',
    element: '얼음',
    role: '지원',
    builds: [
      {
        four: '자유의 블루스',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/soukaku/build',
      },
    ],
  },
  {
    id: 'lucy',
    name: '루시',
    element: '불',
    role: '지원',
    builds: [
      {
        four: '달빛 기사의 칭송',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/lucy/build',
      },
    ],
  },
  {
    id: 'burnice',
    name: '버니스',
    element: '불',
    role: '이상',
    builds: [
      {
        four: '자유의 블루스',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/burnice/build',
      },
    ],
  },
  {
    id: 'piper',
    name: '파이퍼',
    element: '물리',
    role: '이상',
    builds: [
      {
        four: '송곳니 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/piper/build',
      },
    ],
  },
  {
    id: 'grace',
    name: '그레이스',
    element: '전기',
    role: '이상',
    builds: [
      {
        four: '썬더 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/grace/build',
      },
    ],
  },
  {
    id: 'koleda',
    name: '콜레다',
    element: '불',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/koleda/build',
      },
    ],
  },
  {
    id: 'anby',
    name: '엔비',
    element: '전기',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/anby/build',
      },
    ],
  },
  {
    id: 'seth',
    name: '세스',
    element: '전기',
    role: '방어',
    builds: [
      {
        four: '고요 속의 별',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/seth/build',
      },
    ],
  },
  {
    id: 'pan-yinhu',
    name: '반인호',
    element: '물리',
    role: '방어',
    builds: [
      {
        four: '고요 속의 별',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/pan-yinhu/build',
      },
    ],
  },
  {
    id: 'yuzuha',
    name: '유즈하',
    element: '물리',
    role: '지원',
    builds: [
      {
        four: '달빛 기사의 칭송',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/yuzuha/build',
      },
    ],
  },
  {
    id: 'nekomata',
    name: '네코마타',
    element: '물리',
    role: '강공',
    builds: [
      {
        four: '딱따구리 일렉트로',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/nekomata/build',
      },
    ],
  },
  {
    id: 'corin',
    name: '코린',
    element: '물리',
    role: '강공',
    builds: [
      {
        four: '복어 일렉트로',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/corin/build',
      },
    ],
  },
  {
    id: 'billy',
    name: '빌리',
    element: '물리',
    role: '강공',
    builds: [
      {
        four: '딱따구리 일렉트로',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/billy/build',
      },
    ],
  },
  {
    id: 'anton',
    name: '앤톤',
    element: '전기',
    role: '강공',
    builds: [
      {
        four: '썬더 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/anton/build',
      },
    ],
  },
  {
    id: 'ben',
    name: '벤',
    element: '불',
    role: '방어',
    builds: [
      {
        four: '불지옥 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/ben/build',
      },
    ],
  },
  {
    id: 'pulchra',
    name: '펄크라',
    element: '물리',
    role: '격파',
    builds: [
      {
        four: '산림의 왕',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/pulchra/build',
      },
    ],
  },
  {
    id: 'seed',
    name: '「시드」',
    element: '전기',
    role: '강공',
    builds: [
      {
        four: 'Dawn&#x27;s Bloom',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/seed/build',
      },
    ],
  },
  {
    id: 'alice',
    name: '앨리스',
    element: '물리',
    role: '이상',
    builds: [
      {
        four: '송곳니 메탈',
        note: 'zzz-build.com 에이전트별 추천 4+2 세트입니다.',
        source: 'zzz-build.com',
        sourceUrl: 'https://www.zzz-build.com/agents/alice/build',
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
  '제네시스 플레어': '#ff9e4a',
  서슬: '#e0e0e0',
  요원: '#b0bec5',
};

export function findRecommendation(idOrName: string): CharacterRecommendation | undefined {
  const q = idOrName.trim().toLowerCase();
  return RECOMMENDATIONS.find(
    (r) => r.id === q || r.name.toLowerCase() === q || r.name.replace(/\s/g, '').includes(q.replace(/\s/g, '')),
  );
}