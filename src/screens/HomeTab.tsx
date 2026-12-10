import React from 'react';
import { Card } from '../components/ui';

export default function HomeTab() {
  return (
    <div className="stack">
      <Card title="Diski — 젠레스 존 제로 드라이브 디스크 도우미" subtitle="계정 상태를 입력하고, 명중 목표와 디스크 교체 데미지를 계산합니다.">
        <div className="stack" style={{ gap: 8 }}>
          <p style={{ margin: 0 }}>
            Diski는 젠레스 존 제로(Zenless Zone Zero)의 드라이브 디스크를 촬영·입력해서 전체 스펙을 계산하고,
            명중 목표와 디스크 교체 데미지를 보여 주는 팬메이드 도구입니다. 게임 계정·메모리와 연동하지 않으며,
            촬영한 이미지는 서버로 보내지 않고 기기 안에서만 읽습니다.
          </p>
          <p style={{ margin: 0 }} className="small muted">
            현재 버전: v0.8.1 · 나노카 공개 수치 기준 · HoYoverse와 관계없는 팬메이드 도구
          </p>
        </div>
      </Card>

      <Card title="빠른 시작" subtitle="처음 쓸 때 이 순서대로 하면 됩니다.">
        <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>왼쪽 메뉴에서 <b>프리셋</b> 탭을 엽니다.</li>
          <li><b>캐릭터</b> 카드에서 캐릭터를 선택합니다. 최근 선택 캐릭터가 먼저 보입니다.</li>
          <li><b>W-엔진</b> 카드에서 엔진을 선택합니다. 전용 엔진은 목록 맨 위에 자동 표시됩니다.</li>
          <li>돌파(0~6)와 엔진 재련(1~5)을 슬라이더로 맞춥니다.</li>
          <li>디스크 1~6번에서 세트를 고르고, 4~6번은 주옵션·부옵션·강화 횟수를 입력합니다. 1~3번 주옵션과 +15 강화는 고정입니다.</li>
          <li>카메라로 읽기 버튼으로 HoYoLab 화면을 읽어 디스크 정보를 빠르게 채울 수 있습니다.</li>
          <li><b>프리셋 저장</b>으로 현재 상태를 저장합니다. 캐릭터마다 여러 개 저장할 수 있습니다.</li>
          <li><b>계산기</b> 탭에서 명중 목표를 세우고, <b>성능 비교</b> 탭에서 디스크 교체 데미지를 비교합니다.</li>
        </ol>
      </Card>

      <Card title="탭 안내" subtitle="왼쪽 메뉴(☰)에서 탭을 바꿉니다.">
        <div className="stack" style={{ gap: 8 }}>
          <div className="kv"><span>홈</span><span>사용법·용어·안내 (이 화면)</span></div>
          <div className="kv"><span>프리셋</span><span>계정 상태 입력·저장. 프리셋 목록 / 프리셋 제작 및 수정 하위 탭</span></div>
          <div className="kv"><span>계산기</span><span>명중 목표 3방식, 디스크 비교(딜러 전용)</span></div>
          <div className="kv"><span>마이 디스크</span><span>OCR로 읽은 디스크 보관·필터·프리셋에 넣기</span></div>
          <div className="kv"><span>강화도우미</span><span>카메라로 디스크 읽기와 강화 보조</span></div>
          <div className="kv"><span>성능 비교</span><span>딜러 캐릭터 선택 후 프리셋/마이 디스크 교체 데미지 비교</span></div>
        </div>
      </Card>

      <Card title="용어 설명" subtitle="앱에서 쓰는 말의 뜻입니다.">
        <div className="stack" style={{ gap: 6 }}>
          <div className="kv"><span>프리셋</span><span>캐릭터·엔진·디스크 6개 상태를 한 묶음으로 저장한 것</span></div>
          <div className="kv"><span>드라이브 디스크</span><span>캐릭터에 장착하는 장비. 1~6번 슬롯</span></div>
          <div className="kv"><span>세트</span><span>디스크 2개 또는 4개가 같은 세트일 때 발동하는 효과</span></div>
          <div className="kv"><span>주옵션(Main stat)</span><span>디스크의 가장 큰 능력치. 1~3번은 고정, 4~6번은 선택</span></div>
          <div className="kv"><span>부옵션(Substat)</span><span>디스크에 붙는 추가 능력치. 한 줄당 0~5회 강화</span></div>
          <div className="kv"><span>강화 횟수(rolls)</span><span>부옵션 한 줄을 강화한 횟수. 0~5. 적용값 = 1회 기본값 × (강화 횟수 + 1)</span></div>
          <div className="kv"><span>명중</span><span>0레벨 유효 부옵 줄 수 + 유효 부옵 강화 횟수(3옵 4번째 해금 부옵 유효 시 +1)</span></div>
          <div className="kv"><span>유효 부옵</span><span>캐릭터에게 의미 있는 부옵션(예: 공격력·치명타). 계산기에 칩으로 고름</span></div>
          <div className="kv"><span>돌파(Mindscape)</span><span>캐릭터 돌파 단계 0~6. 0돌 = 명함</span></div>
          <div className="kv"><span>재련(Engine rank)</span><span>W-엔진 재련 1~5</span></div>
          <div className="kv"><span>코어 스킬</span><span>캐릭터 코어 스킬 단계. 이 앱에서는 F 고정</span></div>
          <div className="kv"><span>에너지 자동 회복</span><span>초당 에너지 회복량. 입력은 소수(60% → 0.6)</span></div>
          <div className="kv"><span>치명타 확률/피해</span><span>크리티컬 발생 확률과 피해 배율</span></div>
          <div className="kv"><span>관통률/관통 수치</span><span>방어 관통 관련 스탯</span></div>
          <div className="kv"><span>이상 장악력/마스터리</span><span>이상(Anomaly) 관련 스탯</span></div>
          <div className="kv"><span>충격력(Impact)</span><span>적의 그로기(Stun) 관련 스탯</span></div>
          <div className="kv"><span>OCR</span><span>카메라·이미지·화면 공유로 글자를 읽어 디스크 정보를 채우는 기능</span></div>
          <div className="kv"><span>마이 디스크</span><span>OCR로 읽은 디스크를 모아 두는 보관함</span></div>
        </div>
      </Card>

      <Card title="고정값" subtitle="바꿀 수 없는 값입니다. UI에 따로 표시하지 않습니다.">
        <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>캐릭터 레벨 60</li>
          <li>코어 스킬 F</li>
          <li>디스크 강화 +15</li>
          <li>1~3번 디스크 주옵션: HP 2,200 / 공격력 316 / 방어력 184</li>
        </ul>
      </Card>

      <Card title="디스크 OCR 사용법" subtitle="카메라·이미지·화면 공유·글자 붙여넣기.">
        <div className="stack" style={{ gap: 8 }}>
          <p style={{ margin: 0 }}>입력 방식: 카메라 촬영, 이미지 파일, 화면 공유, 글자 붙여넣기. 한국어 + 영어. OCR 엔진과 학습 데이터가 앱에 포함되어 오프라인 동작합니다.</p>
          <p style={{ margin: 0 }}>결과는 주옵션·부옵션·강화 횟수를 미리보기로 보여 주고, 기본 체크 상태로 프리셋 적용 + 마이 디스크 담기를 합니다.</p>
          <p style={{ margin: 0 }}><b>연속으로 읽기</b>를 켜면 확인할 때마다 다음 디스크 번호로 넘어가 1~6번을 이어서 채웁니다.</p>
          <div className="hint-box">
            <b>HoYoLab에서 디스크 보기</b>
            <ol className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li>HoYoLab에서 젠레스 존 제로 계정으로 로그인합니다.</li>
              <li>계정 정보에 들어가 캐릭터를 누릅니다.</li>
              <li>아래로 내리면 장착한 디스크 6개가 모두 보입니다.</li>
              <li>그 화면을 캡처하거나 화면 공유로 읽어 옵니다.</li>
            </ol>
          </div>
          <p style={{ margin: 0 }} className="small muted">
            OCR 화면이 잘려 보일 때: 카메라 미리보기는 기기 화면 비율에 맞춰 보여 주기 때문에 가장자리가 잘릴 수 있습니다.
            읽으려는 숫자가 화면 안쪽에 들어오게 맞추고, 그래도 잘리면 이미지 파일이나 화면 공유를 쓰세요.
            인식하지 못한 값은 '확인 필요'로 표시되고 직접 고칠 수 있습니다.
          </p>
        </div>
      </Card>

      <Card title="저장과 백업" subtitle="브라우저 저장소에 자동 저장됩니다.">
        <div className="stack" style={{ gap: 6 }}>
          <p style={{ margin: 0 }}>브라우저 저장소(localStorage)에 <code>diski.account.v2</code> 키로 저장합니다. 프리셋, 마이 디스크, 목표, 초안, 유효 옵션 묶음이 함께 들어갑니다.</p>
          <p style={{ margin: 0 }}>이전 키 <code>diski.total.v1</code> 값은 처음 한 번만 옮깁니다.</p>
          <p style={{ margin: 0 }}>사이트 데이터를 지우면 함께 지워집니다. 중요한 값은 프리셋 탭의 <b>파일로 내보내기</b>로 백업하세요.</p>
        </div>
      </Card>

      <Card title="제한 사항·주의" subtitle="정확도와 계산 조건입니다.">
        <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>실제 게임 화면과 실제 기기에서의 카메라·화면 공유 정확도는 이용자 환경에 따라 다릅니다.</li>
          <li>카메라와 화면 공유는 브라우저 권한이 필요합니다. 권한이 없으면 이미지 파일이나 글자 붙여넣기를 쓰세요.</li>
          <li>디스크 비교는 적 방어력 952.8, 같은 스킬 계수, 같은 파티 조건(버프 0)으로 계산합니다.</li>
          <li>캐릭터·세트·엔진 이미지는 Enka.Network CDN에서 불러옵니다. 인터넷이 없으면 일부 이미지가 ?로 보입니다.</li>
          <li>일부 캐릭터의 전용 엔진은 게임 데이터에 아이콘이 없어 ?로 보일 수 있습니다.</li>
          <li>부옵션의 강화 횟수 합은 5 이하여야 정상 디스크입니다. 5를 넘으면 '잘못된 디스크' 경고가 뜹니다.</li>
          <li>이 도구는 HoYoverse와 관계없는 팬메이드 도구입니다.</li>
        </ul>
      </Card>
    </div>
  );
}
