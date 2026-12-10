import React from 'react';
import { navigate } from '../lib/router';
import type { BaseStats, Preset } from '../lib/types';

export interface InfoNeed {
  key: keyof BaseStats;
  label: string;
  /** 이 값이 왜 필요한지 한 줄 설명 */
  why: string;
}

/**
 * 계산에 필요한데 비어 있는 기초 수치만 알려 준다.
 * 모든 값을 요구하지 않고, 화면이 실제로 쓰는 항목만 needs로 넘긴다.
 */
export default function PresetInfoHint({ preset, needs }: { preset: Preset | null; needs: InfoNeed[] }) {
  if (!preset) return null;
  const missing = needs.filter((n) => !(Number(preset.base[n.key]) > 0));
  if (missing.length === 0) return null;
  return (
    <div className="banner info-hint">
      <span aria-hidden="true">ⓘ</span>
      <div>
        <b>{preset.name}</b> 프리셋에 {missing.map((m) => m.label).join(', ')} 값이 없습니다. 입력하면 결과가 더 정확해집니다.
        <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
          {missing.map((m) => (
            <li key={String(m.key)}>
              <b>{m.label}</b> — {m.why}
            </li>
          ))}
        </ul>
        <button type="button" className="link-btn" onClick={() => navigate(`presets/${preset.id}`)}>
          프리셋에서 입력하기
        </button>
      </div>
    </div>
  );
}
