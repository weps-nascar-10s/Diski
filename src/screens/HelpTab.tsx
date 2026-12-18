import { useState } from 'react';
import { Button } from '../components/ui';
import { detectPlatform, supportsScreenShare, type Platform } from '../lib/menuMode';

function sectionsFor(platform: Platform): { title: string; body: string[]; image?: string }[] {
  const screenShare = supportsScreenShare(platform);
  const readSteps = screenShare
    ? [
        '1. 마이 디스크 탭에서 디스크 읽기를 누릅니다.',
        '2. 카메라 촬영, 이미지 파일, 화면 공유 중 하나를 고릅니다.',
        platform === 'electron'
          ? '3. 화면 공유에서 캡처할 게임 창을 고른 뒤 화면 공유를 시작합니다.'
          : '3. 화면 공유를 고르면 브라우저가 공유할 화면이나 창을 묻습니다.',
        '4. 카메라/이미지 업로드는 전체 사진을 분석합니다 (정확도 우선).',
        '5. 화면 공유는 빠른 영역 기반 읽기를 사용합니다.',
        '6. 인식하지 못한 값은 확인 필요로 표시되며 직접 고칠 수 있습니다.',
      ]
    : [
        '1. 마이 디스크 탭에서 디스크 읽기를 누릅니다.',
        '2. 카메라 촬영 또는 이미지 파일을 고릅니다.',
        platform === 'native'
          ? '3. APK에서는 화면 공유를 지원하지 않습니다.'
          : '3. 이 브라우저에서는 화면 공유를 지원하지 않습니다.',
        '4. 카메라/이미지 업로드는 전체 사진을 분석합니다 (정확도 우선).',
        '5. 인식하지 못한 값은 확인 필요로 표시되며 직접 고칠 수 있습니다.',
      ];
  return [
  {
    title: '탭 안내',
    body: [
      '홈 — 사용법, 빠른 시작, 용어 설명.',
      '프리셋 — 캐릭터·엔진·디스크 6개를 한 묶음으로 저장.',
      '목표 명중 — 유효 부옵션과 목표 명중 설정.',
      '마이 디스크 — 사진으로 읽거나 직접 등록한 디스크 모음.',
      '강화 확률 — 다음 강화 결과를 미리 확인.',
      '나의 파티 — 파티 3자리를 저장하고 공유.',
      '파티 시너지 — 추가 능력·팀 버프·피해 지수로 파티 점수 확인 (BETA).',
      '디스크 시뮬 — 랜덤 뽑기와 강화 연습 (BETA).',
      '피해 비교 — 디스크 교체 전후 비교.',
      '기록/통계 — 저장된 디스크와 프리셋 통계.',
      '정보 — 기본 스탯 설명, 속성 이상 효과, 관통·방깎 효율, 에테리얼 정보.',
      '도움말 — 사용법과 용어.',
      '설정 — 테마, 메뉴 접근 방식, 자동 저장, 백업.',
    ],
  },
  {
    title: '디스크 읽기 방법',
    image: '/tutorial/camera-1.jpg',
    body: readSteps,
  },
  {
    title: '저장과 백업',
    body: [
      '이 기기 저장소(localStorage)에 자동 저장됩니다.',
      '자동 저장을 끄면 저장 버튼을 눌러야 남습니다.',
      '설정 탭에서 전체 백업 JSON 내보내기/가져오기를 사용하세요.',
      platform === 'web'
        ? '사이트 데이터를 지우면 저장된 값도 지워집니다. 중요한 값은 백업하세요.'
        : '앱 데이터를 지우거나 앱을 삭제하면 저장된 값도 지워집니다. 중요한 값은 백업하세요.',
    ],
  },
  {
    title: '프리셋 만들기',
    image: '/tutorial/preset-1.jpg',
    body: [
      '프리셋 탭 → 프리셋 제작 및 수정에서 캐릭터·엔진을 고릅니다.',
      '디스크 1~6번 세트와 주옵션·부옵션·강화 횟수를 입력합니다.',
      '저장 버튼으로 프리셋을 저장합니다. 마이 디스크에 함께 담기는 기본값은 꺼짐입니다.',
      '프리셋 목록에서 불러오기·복제·이름 변경·삭제가 가능합니다.',
    ],
  },
  {
    title: '목표 명중',
    image: '/tutorial/calc-1.jpg',
    body: [
      '목표 명중 탭의 내 기준 바꾸기에서 유효 부옵션을 칩으로 고릅니다.',
      '명중 = 유효 부옵션 줄 수 + 유효 부옵션 강화 횟수.',
      '목표 3가지 방식: 현재 명중 +1 / 디스크별 목표 / 전체 합계 목표.',
      '디스크별 목표에서는 카드마다 현재/목표 명중을, 자동·전체 합계 목표에서는 카드별 현재 명중을 표시합니다.',
    ],
  },
  {
    title: '마이 디스크',
    image: '/tutorial/mydisks-1.jpg',
    body: [
      '사진으로 읽은 디스크가 모입니다.',
      '디스크 번호·세트·이름·주옵션으로 필터합니다.',
      '프리셋에 넣기로 같은 번호 칸에 바로 넣습니다.',
      '피해 비교의 B 디스크로도 고를 수 있습니다.',
    ],
  },
  {
    title: '피해 비교',
    image: '/tutorial/compare-1.jpg',
    body: [
      '딜러 4직군 프리셋을 고릅니다.',
      '프리셋의 디스크 하나를 마이 디스크로 바꿉니다.',
      '실제 전투 스탯과 강습전 피해 지수를 비교합니다.',
      '결과 복사로 A/B 스탯과 피해 지수를 한 번에 복사합니다.',
    ],
  },
  {
    title: '정보',
    body: [
      '기본 스탯 설명: HP, ATK, DEF, Impact, CRIT Rate, CRIT DMG, PEN, PEN Ratio, Anomaly Mastery, Anomaly Proficiency, Energy Regen의 의미를 봅니다.',
      '속성 이상 효과: 물리·불·얼음·전기·에테르·바람 속성 이상 발동 시 효과를 봅니다.',
      '관통·방깎 효율: 관통과 방어력 감소의 효율을 비교합니다.',
      '에테리얼 정보: Deadly Assault 기준 에테리얼의 HP·ATK·방어력·그로기·이상 축적·약점·저항을 봅니다.',
      '전체 에테리얼 목록은 Nanoka(zzz.nanoka.cc/monster)를 참고합니다.',
    ],
  },
  {
    title: '용어',
    body: [
      '프리셋 — 캐릭터·엔진·디스크 6개를 한 묶음으로 저장한 것.',
      '세트 — 같은 세트 2개 또는 4개를 끼면 발동하는 효과.',
      '주옵션 — 디스크의 가장 큰 능력치.',
      '부옵션 — 디스크에 붙는 추가 능력치. 기본값 1회에 강화 0~5회가 더해집니다.',
      '강화 횟수 — 부옵션 한 줄을 추가로 강화한 횟수. 0~5.',
      '명중 — 유효 부옵션 줄 수 + 유효 부옵션 강화 횟수.',
      '유효 부옵션 — 캐릭터에게 쓸모 있는 부옵션.',
    ],
  },
  {
    title: '다운로드',
    body: [
      '웹 (Production): https://diski-net-wd40q1.freebuff.site/',
      '웹 (Preview): https://diski-net-wd40q1-preview.freebuff.site/',
      'Windows (EXE): https://github.com/weps-nascar-10s/Diski/releases/download/v0.9.98/Diski-0.9.98-setup.exe',
      'Android (APK): https://github.com/weps-nascar-10s/Diski/releases/download/v0.9.98/Diski-0.9.98.apk',
      '모든 빌드 파일: https://github.com/weps-nascar-10s/Diski/releases',
    ],
  },
  ...(screenShare
    ? [
        {
          title: '인식 위치 수정',
          image: '/tutorial/region-edit-1.jpg',
          body: [
            '화면 공유로 읽은 뒤 "인식 위치 수정" 버튼을 누릅니다.',
            '사진 위에 표시된 8개 영역 상자를 드래그해 위치와 크기를 맞춥니다.',
            '상자 안쪽은 이동, 오른쪽 아래 모서리는 크기 조정입니다.',
            '맞춘 뒤 "저장"을 누르면 프로필에 저장되어 다음부터 재사용됩니다.',
            '자동 찾기가 어려우면 설정 → 읽기 영역 → "화면 사진으로 영역 자동 찾기"를 먼저 쓰세요.',
          ],
        },
      ]
    : []),
  {
    title: '문제 해결',
    body: [
      '카메라 미리보기는 기기 화면 비율에 맞춰 보여 주기 때문에 가장자리가 잘릴 수 있습니다.',
      screenShare
        ? '읽으려는 숫자가 화면 안쪽에 들어오게 맞추고, 그래도 잘리면 이미지 파일이나 화면 공유를 쓰세요.'
        : '읽으려는 숫자가 화면 안쪽에 들어오게 맞추고, 그래도 잘리면 이미지 파일을 쓰세요.',
      '권한이 없으면 이미지 파일이나 글자 붙여넣기를 사용하세요.',
    ],
  },
  ];
}

export default function HelpTab({
  account: _account,
  onNavigate,
}: {
  account: any;
  onNavigate: (tab: string) => void;
}) {
  const [open, setOpen] = useState<number | null>(0);
  const sections = sectionsFor(detectPlatform());

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">도움말 / 튜토리얼</h2>
            <p className="card-sub">Diski 사용법과 자주 묻는 내용입니다.</p>
          </div>
        </div>
        <div className="card-body">
          <div className="stack">
            {sections.map((s, i) => (
              <details
                key={s.title}
                className="disclosure"
                open={open === i}
                onToggle={(e) => {
                  if ((e.target as HTMLDetailsElement).open) setOpen(i);
                  else if (open === i) setOpen(null);
                }}
              >
                <summary>{s.title}</summary>
                <div className="disclosure-body">
                  {s.image ? (
                    <div style={{ marginBottom: 8, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                      <img
                        src={s.image}
                        alt={s.title}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                          const next = (e.currentTarget as HTMLImageElement).nextElementSibling as HTMLElement | null;
                          if (next) next.style.display = 'block';
                        }}
                        style={{ width: '100%', height: 'auto', display: 'block' }}
                      />
                      <div style={{ display: 'none', padding: 12, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12 }}>
                        사진 준비 중: {s.image}
                      </div>
                    </div>
                  ) : null}
                  <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
                    {s.body.map((line, idx) => (
                      <li key={idx} className="small">
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <Button variant="primary" onClick={() => onNavigate('disks')}>
              디스크 읽기로 이동
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('home')}>
              홈으로
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
