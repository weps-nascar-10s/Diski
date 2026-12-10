import { describe, expect, it } from 'vitest';
import { makePreset } from './defs';
import type { DiskState } from './types';
import { ASSAULT_SAMPLE, ANOMALY_SAMPLE_A, DANJO_SAMPLE, MYEONGPA_SAMPLE } from './damage';
import {
  applyDiskToAnomaly,
  applyDiskToAssault,
  applyDiskToDanjo,
  applyDiskToMyeongpa,
  applyPresetToAnomaly,
  applyPresetToAssault,
  applyPresetToDanjo,
  applyPresetToMyeongpa,
  diskContribution,
} from './damageImport';

const disk = (patch: Partial<DiskState> = {}): DiskState => ({
  slot: 4,
  mainStat: 'critRate',
  level: 15,
  initialLines: 4,
  setId: null,
  substats: [
    { id: 'atkPct', rolls: 2 },
    { id: 'critDmg', rolls: 1 },
    { id: 'anomalyMastery', rolls: 3 },
    { id: 'atkFlat', rolls: 1 },
  ],
  ...patch,
});

describe('디스크 → 데미지 계산기 연동', () => {
  it('주옵션과 부옵션을 롤 수치로 환산한다', () => {
    const c = diskContribution(disk());
    expect(c.sub.critRate).toBe(24);
    expect(c.sub.atkPct).toBe(6);
    expect(c.sub.critDmg).toBe(4.8);
    expect(c.sub.anomalyMastery).toBe(27);
    expect(c.sub.atkFlat).toBe(19);
  });

  it('4번 이상 마스터리와 6번 이상 장악력%를 구분한다', () => {
    const proficiency = diskContribution(disk({ slot: 4, mainStat: 'anomalyMastery', substats: [] }));
    expect(proficiency.sub.anomalyMastery).toBe(92);
    expect(proficiency.anomalyMasteryPct).toBe(0);

    const mastery = diskContribution(disk({ slot: 6, mainStat: 'anomalyProficiencyPct', substats: [] }));
    expect(mastery.sub.anomalyMastery).toBe(0);
    expect(mastery.anomalyMasteryPct).toBe(30);
  });

  it('강공 입력에 디스크 수치를 더한다', () => {
    const out = applyDiskToAssault(ASSAULT_SAMPLE, disk());
    expect(out.diskAtkPct).toBe(ASSAULT_SAMPLE.diskAtkPct + 6);
    expect(out.diskFlatAtkLines).toBeCloseTo(ASSAULT_SAMPLE.diskFlatAtkLines + 1, 8);
    expect(out.critRatePct).toBe(ASSAULT_SAMPLE.critRatePct + 24);
    expect(out.selfCritDmgPct).toBe(ASSAULT_SAMPLE.selfCritDmgPct + 4.8);
  });

  it('명파·단조·이상 입력에 각각 필요한 수치만 더한다', () => {
    const myeongpa = applyDiskToMyeongpa(MYEONGPA_SAMPLE, disk());
    expect(myeongpa.diskAtkPct).toBe(MYEONGPA_SAMPLE.diskAtkPct + 6);
    expect(myeongpa.penBuff).toBe(MYEONGPA_SAMPLE.penBuff);

    const danjo = applyDiskToDanjo(DANJO_SAMPLE, disk());
    expect(danjo.townCritPct).toBe(DANJO_SAMPLE.townCritPct + 24);
    expect(danjo.townCritDmgPct).toBe(DANJO_SAMPLE.townCritDmgPct + 4.8);

    const anomaly = applyDiskToAnomaly(ANOMALY_SAMPLE_A, disk());
    expect(anomaly.baseMastery).toBe(ANOMALY_SAMPLE_A.baseMastery + 27);
    expect(anomaly.diskAtkPct).toBe(ANOMALY_SAMPLE_A.diskAtkPct + 6);
  });
});

describe('활성 프리셋 → 데미지 계산기 연동', () => {
  const preset = makePreset('p1', '테스트');
  preset.base.atk = 3000;
  preset.base.hp = 15000;
  preset.base.def = 1000;
  preset.base.critRate = 55;
  preset.base.critDmg = 120;
  preset.base.penRate = 12;
  preset.base.anomalyProficiency = 420;
  preset.base.anomalyMastery = 130;

  it('프리셋 최종 공격력·치명타·관통률을 강공에 넣는다', () => {
    const out = applyPresetToAssault(ASSAULT_SAMPLE, preset);
    expect(out.manualTownAtk).toBe(3000);
    expect(out.critRatePct).toBe(55);
    expect(out.selfCritDmgPct).toBe(120);
    expect(out.penRatePct).toBe(12);
  });

  it('명파·단조에 체력·방어력과 치명타를 넣는다', () => {
    const myeongpa = applyPresetToMyeongpa(MYEONGPA_SAMPLE, preset);
    expect(myeongpa.manualTownAtk).toBe(3000);
    expect(myeongpa.manualTownHp).toBe(15000);

    const danjo = applyPresetToDanjo(DANJO_SAMPLE, preset);
    expect(danjo.manualTownDef).toBe(1000);
    expect(danjo.townCritPct).toBe(55);
    expect(danjo.townCritDmgPct).toBe(120);
  });

  it('이상 계산기에는 이상 마스터리·이상 장악력을 구분해 넣는다', () => {
    const out = applyPresetToAnomaly(ANOMALY_SAMPLE_A, preset);
    expect(out.manualTownAtk).toBe(3000);
    expect(out.baseMastery).toBe(420);
    expect(out.baseAnomalyMastery).toBe(130);
    expect(out.penRatePct).toBe(12);
  });
});
