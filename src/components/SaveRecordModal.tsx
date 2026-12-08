import React, { useEffect, useState } from 'react';
import { Button, Field, Modal, Segment } from './ui';
import type { RecordOutcome } from '../lib/types';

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
  onSave: (name: string, notes: string, tags: string[], actualOutcome?: RecordOutcome) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  const [actualOutcome, setActualOutcome] = useState<RecordOutcome | ''>('');

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setNotes('');
      setTags('');
      setActualOutcome('');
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
                actualOutcome || undefined,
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
        <Field label="실제 결과" hint="유지/폐기를 기록하면 통계의 추천 정확도에 반영됩니다. 나중에 기록 화면에서도 바꿀 수 있습니다.">
          <Segment
            ariaLabel="실제 결과"
            value={actualOutcome}
            options={[
              { value: '', label: '미기록' },
              { value: 'keep', label: '유지' },
              { value: 'discard', label: '폐기' },
            ]}
            onChange={setActualOutcome}
          />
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
