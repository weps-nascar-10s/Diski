import React from 'react';
import type { Account } from '../lib/account';
import {
  PresetIcon,
  CalculatorIcon,
  MyDiskIcon,
  EnhanceIcon,
  CompareIcon,
} from '../components/TabIcons';

type HomeTabId = 'preset' | 'calc' | 'disks' | 'enhance' | 'compare';

const ACTIONS: {
  tab: HomeTabId;
  Icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  tone: 'mint' | 'blue' | 'violet' | 'amber';
}[] = [
  { tab: 'preset', Icon: PresetIcon, title: '프리셋 만들기', desc: '캐릭터 · 엔진 · 디스크 6개 입력', tone: 'mint' },
  { tab: 'disks', Icon: MyDiskIcon, title: '마이 디스크', desc: '디스크를 읽어 모으고 관리', tone: 'blue' },
  { tab: 'compare', Icon: CompareIcon, title: '디스크 비교', desc: '교체했을 때 피해 차이 확인', tone: 'violet' },
  { tab: 'enhance', Icon: EnhanceIcon, title: '강화 확률', desc: '목표 명중 도달 확률 계산', tone: 'amber' },
];

const FLOW = [
  { title: '읽기', desc: '카메라 · 이미지 · 화면 공유', Icon: MyDiskIcon },
  { title: '확인', desc: '인식값을 보고 고치기', Icon: CalculatorIcon },
  { title: '비교', desc: '바꾼 뒤 피해 차이 보기', Icon: CompareIcon },
];

const GLOSSARY = [
  { term: '프리셋', desc: '캐릭터·엔진·디스크 6개 상태를 한 묶음으로 저장한 것' },
  { term: '드라이브 디스크', desc: '캐릭터에 장착하는 장비. 1~6번 슬롯' },
  { term: '세트', desc: '디스크 2개 또는 4개가 같은 세트일 때 발동하는 효과' },
  { term: '주옵션', desc: '디스크의 가장 큰 능력치. 1~3번은 고정, 4~6번은 선택' },
  { term: '부옵션', desc: '디스크에 붙는 추가 능력치. 한 줄당 0~5회 강화' },
  { term: '강화 횟수', desc: '부옵션 한 줄을 강화한 횟수. 0~5' },
  { term: '명중', desc: '유효 부옵션 줄 수 + 유효 부옵션 강화 횟수' },
  { term: '유효 부옵션', desc: '캐릭터에게 의미 있는 부옵션(예: 공격력·치명타)' },
  { term: '돌파', desc: '캐릭터 돌파 단계 0~6. 0돌 = 명함' },
  { term: '재련', desc: 'W-엔진 재련 1~5' },
  { term: '이상 마스터리', desc: '이상 피해 관련 스탯' },
  { term: '글자 인식(OCR)', desc: '카메라·이미지·화면 공유로 글자를 읽어 채우는 기능' },
];

const NOTES = [
  '촬영한 이미지는 서버로 보내지 않고 이 기기 안에서만 읽습니다.',
  '디스크 비교의 피해 지수는 같은 조건에서 디스크 교체 효과만 비교합니다.',
  '부옵션 강화 횟수의 합은 디스크 레벨 ÷ 3과 같아야 합니다. +15는 5회입니다.',
  '브라우저 사이트 데이터를 지우면 저장한 값도 지워집니다. 중요한 값은 파일로 내보내세요.',
];

export default function HomeTab({
  account,
  onNavigate,
}: {
  account: Account;
  onNavigate: (tab: HomeTabId) => void;
}) {
  return (
    <div className="stack hub">
      <section className="hub-hero">
        <div className="hub-hero-text">
          <span className="hub-eyebrow">DISKI · 젠레스 존 제로</span>
          <h1 className="hub-title">
            디스크 작업을 <em>한눈에</em>
          </h1>
          <p className="hub-sub">읽고, 고치고, 비교하세요. 내 기기 안에서만 동작합니다.</p>
        </div>
        <div className="hub-stats">
          <button type="button" className="hub-stat" onClick={() => onNavigate('preset')}>
            <b>{account.presets.length}</b>
            <span>저장된 프리셋</span>
          </button>
          <button type="button" className="hub-stat" onClick={() => onNavigate('disks')}>
            <b>{account.myDisks.length}</b>
            <span>마이 디스크</span>
          </button>
        </div>
      </section>

      <section className="hub-actions" aria-label="빠른 시작">
        {ACTIONS.map((action) => (
          <button
            key={action.tab}
            type="button"
            className={`hub-action hub-${action.tone}`}
            onClick={() => onNavigate(action.tab)}
          >
            <span className="hub-action-icon" aria-hidden="true">
              <action.Icon />
            </span>
            <span className="hub-action-body">
              <b>{action.title}</b>
              <small>{action.desc}</small>
            </span>
            <span className="hub-action-arrow" aria-hidden="true">
              →
            </span>
          </button>
        ))}
      </section>

      <section className="hub-card">
        <h2 className="hub-card-title">이렇게 쓰세요</h2>
        <ol className="hub-flow">
          {FLOW.map((step, index) => (
            <React.Fragment key={step.title}>
              {index > 0 ? (
                <li className="hub-flow-arrow" aria-hidden="true">
                  →
                </li>
              ) : null}
              <li className="hub-flow-step">
                <span className="hub-flow-num">{index + 1}</span>
                <span className="hub-flow-icon" aria-hidden="true">
                  <step.Icon />
                </span>
                <div>
                  <b>{step.title}</b>
                  <small>{step.desc}</small>
                </div>
              </li>
            </React.Fragment>
          ))}
        </ol>
      </section>

      <section className="hub-card hub-terms-card">
        <details>
          <summary>
            <span className="hub-summary-ico" aria-hidden="true">?</span>
            용어가 낯설면 펼쳐 보세요
          </summary>
          <div className="hub-terms">
            {GLOSSARY.map((item) => (
              <div className="hub-term" key={item.term}>
                <b>{item.term}</b>
                <span>{item.desc}</span>
              </div>
            ))}
          </div>
          <ul className="hub-notes">
            {NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
