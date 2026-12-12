import type { ComponentType } from 'react';
import { Button } from '../components/ui';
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
  Icon: ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  tone: 'mint' | 'blue' | 'violet' | 'amber';
}[] = [
  { tab: 'disks', Icon: MyDiskIcon, title: '디스크 읽기', desc: '카메라 · 화면 공유 · 스크린샷', tone: 'mint' },
  { tab: 'enhance', Icon: EnhanceIcon, title: '강화 확률', desc: '레벨이 오르면 자동 판단', tone: 'amber' },
  { tab: 'preset', Icon: PresetIcon, title: '프리셋', desc: '캐릭터 · 디스크 6개 저장', tone: 'blue' },
  { tab: 'compare', Icon: CompareIcon, title: '디스크 비교', desc: '교체 전후 피해 비교', tone: 'violet' },
];

const FLOW = [
  { title: '디스크 화면 보이기', desc: '카메라 · 화면 공유 · 스크린샷', Icon: MyDiskIcon },
  { title: '읽기 누르기', desc: '값이 자동으로 채워짐', Icon: CalculatorIcon },
  { title: '확인하고 저장', desc: '틀린 값만 고치기', Icon: PresetIcon },
];

const GLOSSARY = [
  { term: '프리셋', desc: '캐릭터·엔진·디스크 6개를 한 묶음으로 저장한 것' },
  { term: '드라이브 디스크', desc: '캐릭터에 끼는 장비. 1~6번 슬롯' },
  { term: '세트', desc: '같은 세트 2개 또는 4개를 끼면 발동하는 효과' },
  { term: '주옵션', desc: '디스크의 가장 큰 능력치' },
  { term: '부옵션', desc: '디스크에 붙는 추가 능력치. 한 줄당 0~5회 강화' },
  { term: '강화 횟수', desc: '부옵션 한 줄을 강화한 횟수. 0~5' },
  { term: '명중', desc: '유효 부옵션 줄 수 + 유효 부옵션 강화 횟수' },
  { term: '유효 부옵션', desc: '캐릭터에게 쓸모 있는 부옵션' },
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
            디스크, <em>읽고</em> 비교하세요
          </h1>
          <p className="hub-sub">카메라로 비추고 버튼 한 번. 값을 자동으로 채워 드립니다.</p>
          <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => onNavigate('disks')}>
              디스크 읽기 시작
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('preset')}>
              프리셋 만들기
            </Button>
          </div>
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

      <section className="hub-card">
        <h2 className="hub-card-title">3단계면 끝</h2>
        <ol className="hub-flow">
          {FLOW.map((step, index) => (
            <li className="hub-flow-step" key={step.title}>
              <span className="hub-flow-num">{index + 1}</span>
              <span className="hub-flow-icon" aria-hidden="true">
                <step.Icon />
              </span>
              <div>
                <b>{step.title}</b>
                <small>{step.desc}</small>
              </div>
            </li>
          ))}
        </ol>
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

      <section className="hub-card hub-terms-card">
        <details>
          <summary>
            <span className="hub-summary-ico" aria-hidden="true">?</span>
            용어 보기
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
            <li>이미지는 기기 안에서만 읽습니다. 서버로 보내지 않습니다.</li>
            <li>강화 횟수 합계는 레벨 ÷ 3과 같아야 합니다. +15는 5회입니다.</li>
          </ul>
        </details>
      </section>
    </div>
  );
}
