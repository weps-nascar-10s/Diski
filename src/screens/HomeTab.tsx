import React from 'react';
import { Card, Chip, Field, Segment } from '../components/ui';
import { MENU_POSITION_OPTIONS, type MenuPosition } from '../lib/uiPrefs';
import {
  HomeIcon,
  PresetIcon,
  CalculatorIcon,
  MyDiskIcon,
  EnhanceIcon,
  CompareIcon,
} from '../components/TabIcons';

const TAB_GUIDE = [
  { Icon: HomeIcon, name: '홈', desc: '사용법, 용어, 저장 방법을 모은 안내 화면입니다.' },
  { Icon: PresetIcon, name: '프리셋', desc: '캐릭터·엔진·디스크를 입력하고 저장합니다. 프리셋 목록과 제작·수정을 오갑니다.' },
  { Icon: CalculatorIcon, name: '목표 명중 설정', desc: '유효 부옵션과 디스크별 목표 명중을 정합니다. 디스크 교체 피해는 디스크 비교 탭에서 봅니다.' },
  { Icon: MyDiskIcon, name: '마이 디스크', desc: '디스크를 읽어 모아 두고, 프리셋에 넣거나 디스크 비교 탭에서 씁니다.' },
  { Icon: EnhanceIcon, name: '강화도우미', desc: '디스크를 읽고 목표 명중에 도달할 확률을 계산합니다.' },
  { Icon: CompareIcon, name: '디스크 비교', desc: '프리셋의 디스크 하나를 마이 디스크로 바꿔 실제 스탯과 강습전 피해 지수를 비교합니다.' },
];

const GLOSSARY = [
  { term: '프리셋', desc: '캐릭터·엔진·디스크 6개 상태를 한 묶음으로 저장한 것' },
  { term: '드라이브 디스크', desc: '캐릭터에 장착하는 장비. 1~6번 슬롯' },
  { term: '세트', desc: '디스크 2개 또는 4개가 같은 세트일 때 발동하는 효과' },
  { term: '주옵션', desc: '디스크의 가장 큰 능력치. 1~3번은 고정, 4~6번은 선택' },
  { term: '부옵션', desc: '디스크에 붙는 추가 능력치. 한 줄당 0~5회 강화' },
  { term: '강화 횟수', desc: '부옵션 한 줄을 강화한 횟수. 0~5. 적용값 = 1회 기본값 × (강화 횟수 + 1)' },
  { term: '명중', desc: '0레벨 유효 부옵 줄 수 + 유효 부옵 강화 횟수(3옵 4번째 해금 부옵 유효 시 +1)' },
  { term: '유효 부옵션', desc: '캐릭터에게 의미 있는 부옵션(예: 공격력·치명타). 목표 명중 설정에서 칩으로 고름' },
  { term: '돌파', desc: '캐릭터 돌파 단계 0~6. 0돌 = 명함' },
  { term: '재련', desc: 'W-엔진 재련 1~5' },
  { term: '코어 스킬', desc: '캐릭터 코어 스킬 단계. 이 앱에서는 F 고정' },
  { term: '에너지 자동 회복', desc: '초당 에너지 회복량. 입력은 소수(60% → 0.6)' },
  { term: '치명타 확률/피해', desc: '크리티컬 발생 확률과 피해 배율' },
  { term: '관통률/관통 수치', desc: '방어 관통 관련 스탯' },
  { term: '이상 장악력/마스터리', desc: '이상 피해 관련 스탯' },
  { term: '충격력', desc: '적의 그로기 관련 스탯' },
  { term: '글자 인식(OCR)', desc: '카메라·이미지·화면 공유로 글자를 읽어 디스크 정보를 채우는 기능' },
  { term: '마이 디스크', desc: '글자 인식으로 읽은 디스크를 모아 두는 보관함' },
];

const STEPS = [
  { title: '프리셋을 열고 캐릭터 고르기', body: '왼쪽 위 ☰ 메뉴에서 프리셋을 엽니다. 캐릭터를 고르면 최근에 고른 캐릭터가 먼저 보입니다.' },
  { title: '엔진과 돌파 맞추기', body: 'W-엔진을 고르고 돌파(0~6)와 엔진 재련(1~5)을 슬라이더로 맞춥니다.' },
  { title: '디스크 6개 입력하기', body: '1~3번은 주옵션이 고정입니다. 4~6번은 주옵션·부옵션·강화 횟수를 입력합니다. 프리셋의 디스크는 +15로 저장됩니다.' },
  { title: '카메라나 파일로 빠르게 채우기', body: '디스크 카드의 읽기 버튼을 누르고, 카메라·이미지·화면 공유·글자 중 편한 방법을 고릅니다.' },
  { title: '프리셋 저장하기', body: '프리셋 저장을 누르면 캐릭터별로 여러 개를 저장할 수 있습니다. 마이 디스크에도 함께 담을 수 있습니다.' },
  { title: '목표를 세우고 디스크 비교하기', body: '목표 명중 설정에서 유효 옵션과 목표를 정합니다. 디스크 비교 탭에서 프리셋의 디스크 하나를 마이 디스크로 바꿔 실제 스탯과 피해 지수를 비교합니다.' },
];

const METHODS = [
  { name: '카메라', desc: '후면 카메라를 고정해 촬영' },
  { name: '이미지', desc: '갤러리 사진·스크린샷' },
  { name: '화면 공유', desc: 'PC 게임 화면을 실시간으로' },
  { name: '글자', desc: '이미 읽은 글자를 붙여넣기' },
];

export default function HomeTab({
  menuPosition,
  onMenuPositionChange,
}: {
  menuPosition: MenuPosition;
  onMenuPositionChange: (value: MenuPosition) => void;
}) {
  return (
    <div className="stack home">
      <Card
        title="Diski — 젠레스 존 제로 드라이브 디스크 도우미"
        subtitle="계정 상태를 입력하고, 명중 목표와 디스크 교체 피해 지수를 확인합니다."
      >
        <div className="home-hero">
          <div className="home-kicker">DRIVE DISC WORKSPACE</div>
          <p className="home-lead">
            디스크를 <b>읽고, 고치고, 비교하는</b> 곳입니다. 촬영한 이미지는 서버로 보내지 않고 이 기기 안에서만
            읽습니다. 게임 계정이나 메모리와도 연결하지 않습니다.
          </p>
          <div className="home-pillars">
            <div className="home-pillar">
              <span>01 · GOAL</span>
              <b>목표 설정</b>
              <p>캐릭터·엔진·디스크를 입력해 실제 전투 스탯과 목표 명중을 정합니다.</p>
            </div>
            <div className="home-pillar">
              <span>02 · COMPARE</span>
              <b>디스크 비교</b>
              <p>디스크를 바꿨을 때의 데미지 차이를 같은 조건에서 비교합니다.</p>
            </div>
            <div className="home-pillar">
              <span>03 · OCR</span>
              <b>읽어서 채우기</b>
              <p>카메라·이미지·화면 공유로 디스크 입력을 자동으로 채웁니다.</p>
            </div>
          </div>
          <div className="home-meta">
            <Chip tone="ok">v0.8.5</Chip>
            <span>젠레스 존 제로 3.4 버전 데이터 기준</span>
          </div>
        </div>
      </Card>

      <Card title="빠른 시작" subtitle="처음 쓸 때 이 순서대로 하면 됩니다.">
        <ol className="home-steps">
          {STEPS.map((step, index) => (
            <li className="home-step" key={step.title}>
              <span className="home-step-num">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <b>{step.title}</b>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="탭 안내" subtitle="왼쪽 위 ☰ 메뉴에서 탭을 바꿉니다.">
        <div className="tab-guide">
          {TAB_GUIDE.map((tab) => (
            <div className="tab-guide-item home-tab" key={tab.name}>
              <span className="tab-guide-icon" aria-hidden="true">
                <tab.Icon />
              </span>
              <div>
                <b>{tab.name}</b>
                <p>{tab.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="용어 설명" subtitle="앱에서 쓰는 말의 뜻입니다.">
        <div className="home-terms">
          {GLOSSARY.map((item) => (
            <div className="home-term" key={item.term}>
              <b>{item.term}</b>
              <span>{item.desc}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="디스크 읽기" subtitle="카메라·이미지·화면 공유·글자 붙여넣기.">
        <p className="home-paragraph">
          디스크 상세 화면을 읽으면 <b>세트·번호·주옵션·부옵션·강화 횟수·레벨</b>이 디스크 입력칸에 자동으로
          채워집니다. 인식이 틀리면 그 자리에서 고칠 수 있습니다. 인식 엔진과 학습 데이터가 앱에 들어 있어
          인터넷 없이도 동작합니다.
        </p>
        <div className="home-method-row">
          {METHODS.map((method, index) => (
            <div className="home-method" key={method.name}>
              <span className="home-method-index">{index + 1}</span>
              <b>{method.name}</b>
              <small>{method.desc}</small>
            </div>
          ))}
        </div>
        <div className="home-callout">
          <b>읽은 디스크는 그대로 저장되지 않습니다.</b>
          <p>
            카메라·화면 공유로 계속 읽을 때는 <b>정확도가 더 높은 결과</b>만 미리보기에 반영됩니다. 직접 고친
            뒤에는 자동 인식이 값을 덮어쓰지 않습니다. 마이 디스크에는 <b>+15 디스크만</b> 담을 수 있습니다.
          </p>
        </div>
        <div className="home-callout">
          <b>HoYoLab에서 디스크 보기</b>
          <ol className="home-small-list">
            <li>HoYoLab에서 젠레스 존 제로 계정으로 로그인합니다.</li>
            <li>계정 정보에 들어가 캐릭터를 누릅니다.</li>
            <li>아래로 내리면 장착한 디스크 6개가 모두 보입니다.</li>
            <li>그 화면을 캡처하거나 화면 공유로 읽어 옵니다.</li>
          </ol>
        </div>
        <p className="home-note">
          카메라 미리보기는 기기 화면 비율에 맞춰 보여 주기 때문에 가장자리가 잘릴 수 있습니다. 읽으려는 숫자가
          화면 안쪽에 들어오게 맞추고, 그래도 잘리면 이미지 파일이나 화면 공유를 쓰세요. 인식하지 못한 값은
          <b> 확인 필요</b>로 표시됩니다.
        </p>
      </Card>

      <Card title="저장과 백업" subtitle="이 브라우저에 자동으로 저장됩니다.">
        <div className="home-callout">
          <p>
            프리셋, 마이 디스크, 목표, 초안, 유효 옵션 묶음이 이 브라우저에 자동으로 저장됩니다. 예전 버전에서
            저장한 값은 처음 한 번만 자동으로 옮깁니다.
          </p>
          <p>
            브라우저의 사이트 데이터를 지우면 저장한 값도 함께 지워집니다. 중요한 값은 프리셋 탭의
            <b> 파일로 내보내기</b>로 백업하세요.
          </p>
        </div>
      </Card>

      <Card title="화면 설정" subtitle="메뉴 버튼 위치를 고릅니다. 기본값은 왼쪽 위입니다.">
        <Field label="메뉴 버튼 위치" hint="오른쪽 위는 오른쪽에서, 아래 중앙은 아래에서 탭 목록이 열립니다.">
          <Segment
            value={menuPosition}
            options={MENU_POSITION_OPTIONS}
            onChange={onMenuPositionChange}
            ariaLabel="메뉴 버튼 위치"
          />
        </Field>
      </Card>

      <Card title="제한 사항·주의" subtitle="정확도와 계산 조건입니다.">
        <ul className="home-small-list">
          <li>실제 게임 화면과 실제 기기에서의 카메라·화면 공유 정확도는 이용자 환경에 따라 다릅니다.</li>
          <li>카메라와 화면 공유는 브라우저 권한이 필요합니다. 권한이 없으면 이미지 파일이나 글자 붙여넣기를 쓰세요.</li>
          <li>디스크 비교의 피해 지수는 같은 스킬 계수·파티 조건에서 디스크 교체 효과만 비교합니다. 적 방어력은 952.8·476.4·1588 중에서 고릅니다.</li>
          <li>캐릭터·세트·엔진 이미지는 Enka.Network CDN에서 불러옵니다. 인터넷이 없으면 일부 이미지가 ?로 보입니다.</li>
          <li>일부 캐릭터의 전용 엔진은 게임 데이터에 아이콘이 없어 ?로 보일 수 있습니다.</li>
          <li>부옵션의 강화 횟수 합은 5 이하여야 정상 디스크입니다. 5를 넘으면 '잘못된 디스크' 경고가 뜹니다.</li>
        </ul>
      </Card>
    </div>
  );
}
