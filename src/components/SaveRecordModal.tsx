import React, { useEffect, useState } from 'react';
import { Button, Field, Modal } from './ui';

export function SaveRecordModal({
  open,
  onClose,
  defaultName,
  summary,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  defaultName: string;
  summary: React.ReactNode;
  onSave: (name: string, notes: string, tags: string[]) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setNotes('');
      setTags('');
    }
  }, [open, defaultName]);

  return (
    <Modal
      open={open}
      title="강화 기록 저장"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onSave(
                name,
                notes,
                tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
              );
              onClose();
            }}
          >
            저장
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className="banner">
          <span aria-hidden="true">✎</span>
          <div>저장 버튼을 눌러야만 기록이 생성됩니다(자동 저장 없음). 평가 기준·시드·모델 버전이 함께 동결됩니다.</div>
        </div>
        {summary}
        <Field label="기록 이름">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label="메모">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="선택" />
        </Field>
        <Field label="태그" hint="쉼표로 구분 (예: 치명타 확률, 5번, 테스트)">
          <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
