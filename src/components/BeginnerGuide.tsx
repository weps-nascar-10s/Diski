import React from 'react';
import { Button, Modal } from './ui';
import { navigate } from '../lib/router';

export const GUIDE_SEEN_KEY = 'diski.guide.seen.v1';

const STEPS = [
  {
    title: '1. 캐릭터 프리셋을 만듭니다',
    body: '홈에서 캐릭터를 고르면 기초 수치와 유효 옵션이 자동으로 준비됩니다. 잘 모르면 그대로 두세요. 기본값으로도 계산이 됩니다.',
    action: '프리셋 만들기',
    go: () => navigate('presets'),
  },
  {
    title: '2. OCR 엔진을 준비합니다',
    body: '카메라 OCR 화면에서 “OCR 엔진 불러오기”를 한 번 누릅니다. “OCR 엔진 준비됨”이 보이면 다음 단계로 갑니다.',
    action: '카메라 OCR 열기',
    go: () => navigate('ocr'),
  },
  {
    title: '3. 카메라 또는 창 선택',
    body: '카메라를 쓰지 않아도 됩니다. Windows에서는 “창 선택”으로 게임 창을 고르고 “화면/창 공유”를 누릅니다. 카메라를 쓰면 “카메라 켜기” 후 브라우저 허용을 누릅니다.',
    action: 'OCR 화면 열기',
    go: () => navigate('ocr'),
  },
  {
    title: '4. 게임을 창모드로 바꾸고 디스크 상세 화면을 엽니다',
    body: '게임을 창모드로 바꾼 뒤 디스크 상세 화면을 엽니다. 화면의 네모 가이드 안에 주옵션과 부옵션이 크게 들어오게 맞춥니다. 밝은 곳에서 흔들리지 않게 잡으세요.',
    action: '카메라 OCR 열기',
    go: () => navigate('ocr'),
  },
  {
    title: '5. 확인하고 계산합니다',
    body: '“감시 시작”을 누르면 자동으로 읽습니다. “확인 필요”가 있으면 값을 직접 고칩니다. “계산기에 적용”을 누르면 판정과 점수를 봅니다.',
    action: '계산기 열기',
    go: () => navigate('calculator'),
  },
];

export function BeginnerGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const close = () => {
    try {
      // 한 번 본 뒤에는 자동으로 다시 열지 않는다. 상단 ? 버튼으로 언제든 연다.
      localStorage.setItem(GUIDE_SEEN_KEY, '1');
    } catch {
      // 저장소를 쓸 수 없어도 이번 화면은 닫는다.
    }
    onClose();
  };
  return (
    <Modal
      open={open}
      title="처음이세요? 5단계면 끝납니다"
      onClose={close}
      wide
      footer={
        <>
          <span className="tiny muted" style={{ marginRight: 'auto' }}>상단 ? 버튼으로 언제든 다시 열 수 있습니다.</span>
          <Button variant="ghost" onClick={close}>
            닫기
          </Button>
          <Button variant="primary" onClick={() => { close(); navigate('ocr'); }}>
            OCR 시작
          </Button>
        </>
      }
    >
      <div className="stack" style={{ gap: 10 }}>
        <p className="field-hint" style={{ margin: 0 }}>
          순서대로만 하면 됩니다. 모든 데이터는 이 기기에만 저장되고, 사진은 서버로 보내지 않습니다.
        </p>
        {STEPS.map((s) => (
          <div key={s.title} className="list-item">
            <strong className="small">{s.title}</strong>
            <p className="field-hint" style={{ margin: '4px 0 8px' }}>{s.body}</p>
            <Button size="sm" onClick={() => { close(); s.go(); }}>
              {s.action}
            </Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
