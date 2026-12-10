import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  SCHEMA_VERSION,
  emptyBase,
  makeDisk,
  makePreset,
  makeSet,
  makeProfile,
  makeSettings,
  makeStopRules,
} from '../lib/defs';
import type {
  AppData,
  DiscSet,
  DiskState,
  EvaluationProfile,
  Preset,
  RecordOutcome,
  Settings,
  UpgradeRecord,
} from '../lib/types';
import { uid } from '../lib/util';
import { normalizeSlotTargets } from '../lib/preset';
import { setDisplayDecimals } from '../lib/format';

const KEY = 'diski.data.v1';
const UNDO_KEY = 'diski.undo.v1';
const LEGACY_KEY = 'diski.net.data.v1';
const LEGACY_UNDO_KEY = 'diski.net.undo.v1';

function seed(): AppData {
  const profile = makeProfile(uid('prof'));
  return {
    version: SCHEMA_VERSION,
    presets: [],
    sets: [],
    profiles: [profile],
    records: [],
    settings: makeSettings(),
    meta: { schemaVersion: SCHEMA_VERSION, totalSimRuns: 0, lastBackupAt: null },
    disk: makeDisk(null),
    activePresetId: null,
    activeProfileId: profile.id,
    stopRules: makeStopRules(),
  };
}

/** 저장된 데이터 병합·보정 (필드 누락/구버전 대비) */
export function migrate(raw: unknown): { data: AppData; warning?: string } {
  const base = seed();
  if (!raw || typeof raw !== 'object') return { data: base, warning: '저장 데이터를 읽지 못해 새로 시작합니다.' };
  const r = raw as Partial<AppData> & { version?: number };
  if (typeof r.version === 'number' && r.version > SCHEMA_VERSION) {
    return { data: base, warning: '저장 데이터가 더 높은 버전입니다. 새로 시작합니다(기존 데이터는 덮어쓰지 않도록 백업을 권장).' };
  }
  const profiles = Array.isArray(r.profiles) && r.profiles.length ? (r.profiles as EvaluationProfile[]) : base.profiles;
  const settings = { ...base.settings, ...(r.settings ?? {}) } as Settings;
  const presetsRaw = Array.isArray(r.presets) ? (r.presets as Preset[]) : [];
  // 구버전 프리셋에 없는 신규 기초 수치 필드를 0(미입력)으로 채운다.
  // 슬롯별 목표는 저장 데이터가 짧아도 항상 6개(1~6번)로 보정한다.
  const presets: Preset[] = presetsRaw.map((p) => {
    const uniformTarget = Math.min(9, Math.max(1, Math.round(Number.isFinite(p.uniformTarget) ? p.uniformTarget : 4)));
    return {
      ...p,
      base: { ...emptyBase(), ...(p.base ?? {}) },
      targetMode: p.targetMode === 'perSlot' ? 'perSlot' : 'uniform',
      uniformTarget,
      slotTargets: normalizeSlotTargets(p.slotTargets, uniformTarget),
    };
  });
  const data: AppData = {
    version: SCHEMA_VERSION,
    presets,
    sets: Array.isArray(r.sets) ? (r.sets as DiscSet[]) : [],
    profiles,
    records: Array.isArray(r.records) ? (r.records as UpgradeRecord[]) : [],
    settings,
    meta: { ...base.meta, ...(r.meta ?? {}) },
    disk: (r.disk as DiskState) ?? base.disk,
    activePresetId: typeof r.activePresetId === 'string' ? r.activePresetId : null,
    activeProfileId:
      typeof r.activeProfileId === 'string' && profiles.some((p) => p.id === r.activeProfileId)
        ? r.activeProfileId
        : profiles[0].id,
    stopRules: { ...base.stopRules, ...(r.stopRules ?? {}) },
  };
  if (data.activePresetId && !data.presets.some((p) => p.id === data.activePresetId)) data.activePresetId = null;
  if (!data.disk || !Array.isArray(data.disk.substats)) data.disk = makeDisk(null);
  return { data };
}

interface StoreCtx {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
  flash: (msg: string) => void;
  toast: string | null;
  upsertPreset: (p: Preset) => void;
  deletePreset: (id: string) => void;
  duplicatePreset: (id: string) => void;
  createPreset: () => Preset;
  upsertSet: (s: DiscSet) => void;
  /** 같은 이름이 있으면 그 id를, 없으면 새로 등록하고 id를 반환한다. */
  ensureSet: (name: string, tags?: string[]) => string | null;
  deleteSet: (id: string) => void;
  upsertProfile: (p: EvaluationProfile) => void;
  deleteProfile: (id: string) => void;
  saveRecord: (r: UpgradeRecord) => void;
  deleteRecord: (id: string) => void;
  setRecordOutcome: (id: string, outcome: RecordOutcome | undefined) => void;
  setDisk: (patch: Partial<DiskState> | ((d: DiskState) => DiskState)) => void;
  setSettings: (patch: Partial<Settings>) => void;
  bumpSimRuns: (n: number) => void;
  replaceData: (next: AppData) => void;
  mergeData: (next: AppData) => void;
  reset: (scope: 'records' | 'presets' | 'all') => void;
  undoReset: () => boolean;
  canUndo: boolean;
  reload: () => void;
}

const Ctx = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => {
    try {
      const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
      if (!raw) {
        const d = seed();
        try {
          if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
            d.settings.theme = 'white';
          }
        } catch {
          // ignore
        }
        return d;
      }
      const m = migrate(JSON.parse(raw));
      if (m.warning) console.warn(m.warning);
      return m.data;
    } catch {
      return seed();
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState<boolean>(() => !!(localStorage.getItem(UNDO_KEY) || localStorage.getItem(LEGACY_UNDO_KEY)));
  const timer = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      setToast('저장 공간이 부족합니다. 데이터 화면에서 백업 후 기록을 정리해주세요.');
      console.error(e);
    }
  }, [data]);

  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme;
    document.documentElement.dataset.motion = data.settings.reducedMotion ? 'reduced' : 'full';
    document.documentElement.dataset.chart = data.settings.chartAnimate ? 'on' : 'off';
    setDisplayDecimals(data.settings.decimals);
  }, [data.settings.theme, data.settings.reducedMotion, data.settings.chartAnimate, data.settings.decimals]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const update = useCallback((fn: (d: AppData) => AppData) => {
    setData((cur) => fn(cur));
  }, []);

  const createPreset = useCallback((): Preset => {
    const p = makePreset(uid('pre'), `새 캐릭터 ${data.presets.length + 1}`);
    setData((cur) => ({ ...cur, presets: [...cur.presets, p], activePresetId: p.id }));
    return p;
  }, [data.presets.length]);

  const upsertPreset = useCallback((p: Preset) => {
    setData((cur) => {
      const exists = cur.presets.some((x) => x.id === p.id);
      return {
        ...cur,
        presets: exists ? cur.presets.map((x) => (x.id === p.id ? { ...p, updatedAt: Date.now() } : x)) : [...cur.presets, p],
        activePresetId: p.id,
      };
    });
  }, []);

  const deletePreset = useCallback((id: string) => {
    setData((cur) => ({
      ...cur,
      presets: cur.presets.filter((p) => p.id !== id),
      activePresetId: cur.activePresetId === id ? null : cur.activePresetId,
    }));
  }, []);

  const duplicatePreset = useCallback((id: string) => {
    setData((cur) => {
      const src = cur.presets.find((p) => p.id === id);
      if (!src) return cur;
      const copy: Preset = {
        ...src,
        id: uid('pre'),
        name: `${src.name} 복사`,
        slotTargets: normalizeSlotTargets(src.slotTargets, src.uniformTarget),
        setIds: [...src.setIds],
        slotMainGoals: JSON.parse(JSON.stringify(src.slotMainGoals)),
        weights: { ...src.weights },
        valid: [...src.valid],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      return { ...cur, presets: [...cur.presets, copy] };
    });
  }, []);

  const upsertSet = useCallback((s: DiscSet) => {
    setData((cur) => {
      const exists = cur.sets.some((x) => x.id === s.id);
      return { ...cur, sets: exists ? cur.sets.map((x) => (x.id === s.id ? s : x)) : [...cur.sets, s] };
    });
  }, []);

  const ensureSet = useCallback(
    (name: string, tags: string[] = []): string | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = data.sets.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
      if (existing) return existing.id;
      const s = makeSet(uid('set'), trimmed, tags);
      upsertSet(s);
      return s.id;
    },
    [data.sets, upsertSet],
  );

  const deleteSet = useCallback((id: string) => {
    setData((cur) => ({
      ...cur,
      sets: cur.sets.filter((s) => s.id !== id),
      presets: cur.presets.map((p) => ({ ...p, setIds: p.setIds.filter((x) => x !== id) })),
      disk: cur.disk.setId === id ? { ...cur.disk, setId: null } : cur.disk,
    }));
  }, []);

  const upsertProfile = useCallback((p: EvaluationProfile) => {
    setData((cur) => {
      const exists = cur.profiles.some((x) => x.id === p.id);
      return {
        ...cur,
        profiles: exists ? cur.profiles.map((x) => (x.id === p.id ? { ...p, updatedAt: Date.now() } : x)) : [...cur.profiles, p],
        activeProfileId: p.id,
      };
    });
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setData((cur) => {
      if (cur.profiles.length <= 1) return cur;
      const profiles = cur.profiles.filter((p) => p.id !== id);
      return {
        ...cur,
        profiles,
        activeProfileId: cur.activeProfileId === id ? profiles[0].id : cur.activeProfileId,
      };
    });
  }, []);

  const saveRecord = useCallback((r: UpgradeRecord) => {
    setData((cur) => ({ ...cur, records: [r, ...cur.records] }));
  }, []);

  const deleteRecord = useCallback((id: string) => {
    setData((cur) => ({ ...cur, records: cur.records.filter((r) => r.id !== id) }));
  }, []);

  const setRecordOutcome = useCallback((id: string, outcome: RecordOutcome | undefined) => {
    setData((cur) => ({
      ...cur,
      records: cur.records.map((r) => {
        if (r.id !== id) return r;
        const { actualOutcome: _old, ...rest } = r;
        return outcome ? { ...rest, actualOutcome: outcome } : rest;
      }),
    }));
  }, []);

  const setDisk = useCallback((patch: Partial<DiskState> | ((d: DiskState) => DiskState)) => {
    setData((cur) => ({
      ...cur,
      disk: typeof patch === 'function' ? patch(cur.disk) : { ...cur.disk, ...patch },
    }));
  }, []);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setData((cur) => ({ ...cur, settings: { ...cur.settings, ...patch } }));
  }, []);

  const bumpSimRuns = useCallback((n: number) => {
    setData((cur) => ({ ...cur, meta: { ...cur.meta, totalSimRuns: cur.meta.totalSimRuns + n } }));
  }, []);

  const replaceData = useCallback((next: AppData) => {
    const merged = migrate(next).data;
    setData(merged);
  }, []);

  const mergeData = useCallback((next: AppData) => {
    setData((cur) => {
      const byId = <T extends { id: string }>(a: T[], b: T[]): T[] => {
        const map = new Map(a.map((x) => [x.id, x] as const));
        for (const x of b) map.set(x.id, x);
        return Array.from(map.values());
      };
      return {
        ...cur,
        presets: byId(cur.presets, next.presets),
        sets: byId(cur.sets, next.sets),
        profiles: byId(cur.profiles, next.profiles ?? []),
        records: byId(cur.records, next.records),
        settings: { ...cur.settings, ...next.settings },
        meta: { ...cur.meta, ...next.meta },
      };
    });
  }, []);

  const reset = useCallback((scope: 'records' | 'presets' | 'all') => {
    setData((cur) => {
      try {
        localStorage.setItem(UNDO_KEY, JSON.stringify(cur));
      } catch {
        /* 스냅샷 실패는 무시하지 않고 flash로 알린다 */
      }
      const fresh = seed();
      const next: AppData =
        scope === 'records'
          ? { ...cur, records: [] }
          : scope === 'presets'
            ? { ...cur, presets: [], activePresetId: null }
            : { ...fresh, settings: cur.settings };
      return next;
    });
    setCanUndo(true);
  }, []);

  const undoReset = useCallback(() => {
    try {
      const raw = localStorage.getItem(UNDO_KEY) ?? localStorage.getItem(LEGACY_UNDO_KEY);
      if (!raw) return false;
      const restored = migrate(JSON.parse(raw)).data;
      setData(restored);
      localStorage.removeItem(UNDO_KEY);
      setCanUndo(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  const reload = useCallback(() => {
    try {
      const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
      if (raw) setData(migrate(JSON.parse(raw)).data);
    } catch {
      flash('데이터를 다시 읽지 못했습니다.');
    }
  }, [flash]);

  const value = useMemo<StoreCtx>(
    () => ({
      data,
      update,
      flash,
      toast,
      upsertPreset,
      deletePreset,
      duplicatePreset,
      createPreset,
      upsertSet,
      ensureSet,
      deleteSet,
      upsertProfile,
      deleteProfile,
      saveRecord,
      deleteRecord,
      setRecordOutcome,
      setDisk,
      setSettings,
      bumpSimRuns,
      replaceData,
      mergeData,
      reset,
      undoReset,
      canUndo,
      reload,
    }),
    [
      data,
      update,
      flash,
      toast,
      upsertPreset,
      deletePreset,
      duplicatePreset,
      createPreset,
      upsertSet,
      ensureSet,
      deleteSet,
      upsertProfile,
      deleteProfile,
      saveRecord,
      deleteRecord,
      setRecordOutcome,
      setDisk,
      setSettings,
      bumpSimRuns,
      replaceData,
      mergeData,
      reset,
      undoReset,
      canUndo,
      reload,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('StoreProvider가 없습니다.');
  return ctx;
}

export function useActivePreset(): Preset | null {
  const { data } = useStore();
  return useMemo(() => data.presets.find((p) => p.id === data.activePresetId) ?? null, [data.presets, data.activePresetId]);
}

export function useActiveProfile(): EvaluationProfile {
  const { data } = useStore();
  return useMemo(
    () => data.profiles.find((p) => p.id === data.activeProfileId) ?? data.profiles[0],
    [data.profiles, data.activeProfileId],
  );
}
