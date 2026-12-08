import React from 'react';
import type { StopRules } from '../lib/types';
import { NumberInput, Toggle } from './ui';

export function StopRulesEditor({ rules, onChange }: { rules: StopRules; onChange: (r: StopRules) => void }) {
  const patch = (p: Partial<StopRules>) => onChange({ ...rules, ...p });
  return (
    <div className="stack">
      <Toggle
        label="스탑 룰 사용"
        hint="시뮬레이션·플래너가 같은 규칙을 사용합니다. 꺼두면 +15까지 계속합니다."
        checked={rules.enabled}
        onChange={(v) => patch({ enabled: v })}
      />
      <div style={{ opacity: rules.enabled ? 1 : 0.5 }}>
        <div className="stack">
          <Toggle label="목표 달성 시 중단" checked={rules.goalReached} onChange={(v) => patch({ goalReached: v })} />
          <Toggle label="목표 도달 불가 시 중단" checked={rules.impossible} onChange={(v) => patch({ impossible: v })} />
          <div className="row-between">
            <Toggle
              label="달성 확률이 기준 미만이면 중단"
              checked={rules.successBelowOn}
              onChange={(v) => patch({ successBelowOn: v })}
            />
            <span className="row">
              <NumberInput
                value={rules.successBelow}
                min={1}
                max={99}
                step={5}
                suffix="%"
                ariaLabel="확률 중단 기준"
                onChange={(v) => patch({ successBelow: v })}
              />
            </span>
          </div>
          <div className="row-between">
            <Toggle label="연속 빗나감 중단" checked={rules.failStreakOn} onChange={(v) => patch({ failStreakOn: v })} />
            <span className="row">
              <NumberInput
                value={rules.failStreak}
                min={1}
                max={5}
                ariaLabel="연속 실패 기준"
                onChange={(v) => patch({ failStreak: v })}
              />
              <span className="tiny muted">회</span>
            </span>
          </div>
          <div className="row-between">
            <Toggle
              label="레벨 도달 시 중단"
              checked={rules.levelAtLeastOn}
              onChange={(v) => patch({ levelAtLeastOn: v })}
            />
            <span className="row">
              <NumberInput
                value={rules.levelAtLeast}
                min={3}
                max={15}
                step={3}
                suffix="레벨"
                ariaLabel="중단 레벨"
                onChange={(v) => patch({ levelAtLeast: v })}
              />
            </span>
          </div>
          <Toggle
            label="기대 명중이 목표 미만이면 중단"
            hint="현재 상태의 기대 최종 명중이 목표보다 낮을 때 중단합니다."
            checked={rules.scoreDrop}
            onChange={(v) => patch({ scoreDrop: v })}
          />
        </div>
      </div>
    </div>
  );
}
