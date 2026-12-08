import React from 'react';
import { Button, Stepper } from './ui';
import { navigate } from '../lib/router';
import { resolveTarget } from '../lib/hits';
import { describeDiskChange, slotChange } from '../lib/disk';
import { withTargetForSlot } from '../lib/preset';
import { useActivePreset, useStore } from '../store/store';

/**
 * 계산기·플래너·시뮬·검색의 공통 “현재 기준” 바.
 * 프리셋 / 디스크 번호 / 목표 명중을 같은 위치에서 보여주고 바로 바꾼다.
 * 목표 명중은 프리셋에 저장되므로 화면마다 다른 임시값이 생기지 않는다.
 */
export function ContextBar({ compact = false }: { compact?: boolean }) {
  const { data, setDisk, update, flash } = useStore();
  const preset = useActivePreset();
  if (!preset) return null;

  const slot = data.disk.slot;
  const target = resolveTarget(preset, slot);

  const switchPreset = (id: string) => {
    const next = data.presets.find((p) => p.id === id);
    update((cur) => ({ ...cur, activePresetId: id }));
    if (next) flash(`활성 프리셋: ${next.name}`);
  };

  const changeSlot = (n: number) => {
    if (n === slot) return;
    const next = slotChange(data.disk, n);
    const notes = describeDiskChange(data.disk, next);
    setDisk(next);
    flash(notes.length ? `자동 보정 · ${notes.join(' · ')}` : `${n}번 디스크로 변경했습니다.`);
  };

  const changeTarget = (v: number) => {
    update((cur) => ({
      ...cur,
      presets: cur.presets.map((p) => (p.id === preset.id ? withTargetForSlot(p, slot, v) : p)),
    }));
  };

  return (
    <section className={`context-bar ${compact ? 'context-compact' : ''}`} aria-label="현재 기준">
      <div className="context-main">
        <span className="context-kicker">현재 기준</span>
        <label className="context-field">
          <span>캐릭터 프리셋</span>
          <select
            className="select context-select"
            value={preset.id}
            aria-label="활성 프리셋 선택"
            onChange={(e) => switchPreset(e.target.value)}
          >
            {data.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <div className="context-field">
          <span>디스크 번호</span>
          <div className="context-slots" role="group" aria-label="디스크 번호 선택">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                className={`context-slot ${n === slot ? 'active' : ''}`}
                aria-pressed={n === slot}
                aria-label={`${n}번 디스크`}
                onClick={() => changeSlot(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="context-field context-target">
          <span>
            목표 명중
            <em>{preset.targetMode === 'uniform' ? '전체 공통 · 프리셋 저장' : `${slot}번 개별 · 프리셋 저장`}</em>
          </span>
          <Stepper value={target} min={1} max={9} ariaLabel="목표 명중" onChange={changeTarget} />
        </div>
      </div>

      <div className="context-actions">
        <Button size="sm" variant="ghost" onClick={() => navigate(`presets/${preset.id}`)}>
          프리셋 편집
        </Button>
      </div>
    </section>
  );
}
