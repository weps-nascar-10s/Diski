import React, { useEffect, useRef, useState } from 'react';

export interface DialTab {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  beta?: boolean;
}

const ITEM_H = 48;
const WINDOW_H = 240;

/**
 * 오른쪽 가장자리 다이얼 탭 이동.
 * 가장자리를 위아래로 드래그하면 탭이 차례로 바뀌고, 놓을 때 그 탭으로 이동한다.
 * 가장자리를 한 번 누르면 전체 메뉴가 열린다.
 */
export default function DialNav({
  tabs,
  active,
  accents,
  onSelect,
}: {
  tabs: DialTab[];
  active: string;
  accents: Record<string, string>;
  onSelect: (id: string) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(0);
  const [shift, setShift] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const drag = useRef<{ y: number; index: number; moved: boolean } | null>(null);

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === active));
  const activeTab = tabs[activeIndex] ?? tabs[0];

  useEffect(() => {
    if (!sheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [sheetOpen]);

  const clampIndex = (index: number) => Math.min(tabs.length - 1, Math.max(0, index));
  const indexFromDelta = (start: number, dy: number) => clampIndex(start + Math.round(-dy / ITEM_H));

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { y: event.clientY, index: activeIndex, moved: false };
    setPreview(activeIndex);
    setShift(0);
    setDragging(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const dy = event.clientY - state.y;
    if (!state.moved && Math.abs(dy) < 7) return;
    state.moved = true;
    setShift(Math.max(-120, Math.min(120, dy)));
    const next = indexFromDelta(state.index, dy);
    setPreview((current) => {
      if (current !== next) {
        try {
          navigator.vibrate?.(8);
        } catch {
          // 진동이 없는 기기에서는 그냥 넘어간다.
        }
      }
      return next;
    });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    setShift(0);
    if (!state) return;
    if (!state.moved) {
      setSheetOpen(true);
      return;
    }
    const picked = tabs[indexFromDelta(state.index, event.clientY - state.y)];
    if (picked) onSelect(picked.id);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSheetOpen(true);
      return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const next = tabs[clampIndex(activeIndex + (event.key === 'ArrowDown' ? 1 : -1))];
    if (next) onSelect(next.id);
  };

  return (
    <>
      <div
        className={`dial-rail ${dragging ? 'dragging' : ''}`}
        role="slider"
        tabIndex={0}
        aria-label="탭 이동 다이얼. 위아래로 드래그하거나 화살표 키로 탭을 바꿉니다."
        aria-valuemin={1}
        aria-valuemax={tabs.length}
        aria-valuenow={activeIndex + 1}
        aria-valuetext={activeTab?.label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <span
          className="dial-knob"
          style={{
            ['--dial-accent' as string]: accents[active] || 'var(--accent)',
            ['--dial-shift' as string]: `${shift}px`,
          }}
          aria-hidden="true"
        >
          <span className="dial-knob-ico">{activeTab ? <activeTab.Icon /> : null}</span>
          <span className="dial-knob-grip">
            <i />
            <i />
            <i />
          </span>
        </span>
      </div>

      <div className={`dial-hud ${dragging ? 'show' : ''}`} aria-hidden={!dragging}>
        <div className="dial-hud-window">
          <div
            className="dial-hud-track"
            style={{ transform: `translateY(${(WINDOW_H - ITEM_H) / 2 - preview * ITEM_H}px)` }}
          >
            {tabs.map((tab, index) => (
              <div
                key={tab.id}
                className={`dial-hud-item ${index === preview ? 'on' : ''}`}
                style={{ ['--nav-accent' as string]: accents[tab.id] }}
              >
                <span className="dial-hud-ico" aria-hidden="true">
                  <tab.Icon />
                </span>
                <span>{tab.label}</span>
                {tab.beta ? <span className="beta-tag">BETA</span> : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {sheetOpen ? (
        <div className="more-backdrop" role="presentation" onClick={() => setSheetOpen(false)}>
          <div
            className="more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="전체 메뉴"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="more-handle" aria-hidden="true" />
            <div className="more-head">
              <b>전체 메뉴</b>
              <button type="button" className="more-close" onClick={() => setSheetOpen(false)} aria-label="닫기">
                ×
              </button>
            </div>
            <div className="more-grid dial-sheet-grid">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`more-item ${active === item.id ? 'active' : ''}`}
                  style={{ ['--nav-accent' as string]: accents[item.id] }}
                  onClick={() => {
                    setSheetOpen(false);
                    onSelect(item.id);
                  }}
                >
                  <span className="more-ico" aria-hidden="true">
                    <item.Icon />
                  </span>
                  <span className="more-label">{item.label}</span>
                  {item.beta ? <span className="beta-tag">BETA</span> : null}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
