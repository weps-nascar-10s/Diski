import React, { useState } from 'react';
import { Button, Modal } from './ui';

export function TutorialModal({
  open,
  onClose,
  title,
  image,
  steps,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  image?: string;
  steps: string[];
}) {
  const [imgOk, setImgOk] = useState(true);

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="stack" style={{ gap: 10 }}>
        <div
          style={{
            borderRadius: 12,
            overflow: 'hidden',
            border: '1px solid var(--border)',
            background: 'var(--surface-2)',
            minHeight: 160,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {image && imgOk ? (
            <img
              src={image}
              alt={title}
              loading="lazy"
              decoding="async"
              onError={() => setImgOk(false)}
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          ) : (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
              <div style={{ fontSize: 28, marginBottom: 6 }}>📷</div>
              <div>사진 준비 중</div>
              {image ? (
                <div style={{ fontSize: 11, marginTop: 4, fontFamily: 'monospace' }}>{image}</div>
              ) : null}
              <div style={{ fontSize: 11, marginTop: 6 }}>
                위 경로에 직접 찍은 사진을 넣어 주세요.
              </div>
            </div>
          )}
        </div>
        <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          {steps.map((s, i) => (
            <li key={i} className="small">
              {s}
            </li>
          ))}
        </ol>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Button variant="primary" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function TutorialButton({
  label = '튜토리얼',
  onClick,
}: {
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn btn-sm btn-ghost"
      style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
      aria-label={label}
    >
      ? {label}
    </button>
  );
}
