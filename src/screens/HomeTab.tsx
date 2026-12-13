import type { ComponentType } from 'react';
import { Button } from '../components/ui';
import type { Account } from '../lib/account';
import {
  PresetIcon,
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
  { tab: 'disks', Icon: MyDiskIcon, title: '디스크 읽기', desc: '사진으로 값을 채웁니다', tone: 'mint' },
  { tab: 'enhance', Icon: EnhanceIcon, title: '강화 확률', desc: '다음 강화를 미리 봅니다', tone: 'amber' },
  { tab: 'preset', Icon: PresetIcon, title: '프리셋', desc: '캐릭터 세팅을 저장합니다', tone: 'blue' },
  { tab: 'compare', Icon: CompareIcon, title: '피해 비교', desc: '교체 전후를 비교합니다', tone: 'violet' },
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
          <span className="hub-eyebrow">젠레스 존 제로 · ZZZ 3.4</span>
          <h1 className="hub-title">
            디스크 <em>계산기</em>
          </h1>
          <p className="hub-sub">디스크를 읽으면 명중과 피해 차이를 바로 계산합니다.</p>
          <div className="hub-steps" aria-label="사용 순서">
            <span><b>1</b> 디스크 화면</span>
            <i aria-hidden="true">→</i>
            <span><b>2</b> 읽기</span>
            <i aria-hidden="true">→</i>
            <span><b>3</b> 저장</span>
          </div>
          <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => onNavigate('disks')}>
              디스크 읽기
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('preset')}>
              직접 입력
            </Button>
          </div>
        </div>
        <div className="hub-stats">
          <button type="button" className="hub-stat" onClick={() => onNavigate('disks')}>
            <b>{account.myDisks.length}</b>
            <span>내 디스크</span>
          </button>
          <button type="button" className="hub-stat" onClick={() => onNavigate('preset')}>
            <b>{account.presets.length}</b>
            <span>저장된 프리셋</span>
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
        </details>
      </section>
    </div>
  );
}
