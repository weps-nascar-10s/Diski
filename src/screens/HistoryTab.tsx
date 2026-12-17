import type { Account } from '../lib/account';
import { setEffectLabel } from '../lib/build';
import { mainStatLabel } from '../lib/defs';

export default function HistoryTab({ account }: { account: Account }) {
  const disks = account.myDisks;
  const presets = account.presets;
  const lastSavedAt = Math.max(
    ...disks.map((d) => d.createdAt),
    ...presets.map((p) => p.updatedAt),
    ...account.parties.map((p) => p.updatedAt),
  );
  const hasLastSaved = [disks, presets, account.parties].some((list) => list.length > 0);

  // 슬롯별 개수
  const bySlot = [1, 2, 3, 4, 5, 6].map((slot) => ({
    slot,
    count: disks.filter((d) => d.slot === slot).length,
  }));

  // 세트별 개수
  const setCounts = new Map<string, number>();
  for (const d of disks) {
    const key = d.setId ? setEffectLabel(d.setId) : '미지정';
    setCounts.set(key, (setCounts.get(key) ?? 0) + 1);
  }
  const setRows = [...setCounts.entries()].sort((a, b) => b[1] - a[1]);

  // 주옵션별 개수
  const mainCounts = new Map<string, number>();
  for (const d of disks) {
    const key = mainStatLabel(d.mainStat);
    mainCounts.set(key, (mainCounts.get(key) ?? 0) + 1);
  }
  const mainRows = [...mainCounts.entries()].sort((a, b) => b[1] - a[1]);

  // 읽기 출처별
  const sourceCounts = { camera: 0, screen: 0, manual: 0 } as Record<string, number>;
  for (const d of disks) sourceCounts[d.source] = (sourceCounts[d.source] ?? 0) + 1;

  const formatDate = (ts: number) => {
    try {
      return new Date(ts).toLocaleDateString('ko-KR');
    } catch {
      return '-';
    }
  };

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">기록 / 통계</h2>
            <p className="card-sub">저장된 디스크와 프리셋을 한눈에 봅니다. (읽기 전용)</p>
          </div>
        </div>
        <div className="card-body">
          <div className="stat-grid">
            <div className="stat">
              <div className="stat-label">내 디스크</div>
              <div className="stat-value">{disks.length}</div>
            </div>
            <div className="stat">
              <div className="stat-label">저장된 프리셋</div>
              <div className="stat-value">{presets.length}</div>
            </div>
            <div className="stat">
              <div className="stat-label">유효 부옵 묶음</div>
              <div className="stat-value">{account.validBundles.length}</div>
            </div>
            <div className="stat">
              <div className="stat-label">마지막 저장</div>
              <div className="stat-value" style={{ fontSize: 14 }}>
                {hasLastSaved ? formatDate(lastSavedAt) : '-'}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">슬롯별 디스크 수</h2>
          </div>
        </div>
        <div className="card-body">
          <div className="stat-grid">
            {bySlot.map((r) => (
              <div className="stat" key={r.slot}>
                <div className="stat-label">{r.slot}번 슬롯</div>
                <div className="stat-value">{r.count}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">세트별 분포</h2>
          </div>
        </div>
        <div className="card-body">
          {setRows.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-ico" aria-hidden="true">📭</div>
              <b>저장된 디스크가 없습니다</b>
              <p className="muted small">디스크 읽기로 첫 디스크를 추가하세요.</p>
            </div>
          ) : (
            <div className="bar-list">
              {setRows.map(([name, count]) => (
                <div className="bar-row" key={name}>
                  <span className="bar-label">{name}</span>
                  <span className="bar-value">{count}개</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">주옵션별 분포</h2>
          </div>
        </div>
        <div className="card-body">
          {mainRows.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-ico" aria-hidden="true">📭</div>
              <b>저장된 디스크가 없습니다</b>
              <p className="muted small">디스크 읽기로 첫 디스크를 추가하세요.</p>
            </div>
          ) : (
            <div className="bar-list">
              {mainRows.map(([name, count]) => (
                <div className="bar-row" key={name}>
                  <span className="bar-label">{name}</span>
                  <span className="bar-value">{count}개</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">읽기 출처</h2>
          </div>
        </div>
        <div className="card-body">
          <div className="bar-list">
            <div className="bar-row">
              <span className="bar-label">카메라</span>
              <span className="bar-value">{sourceCounts.camera ?? 0}개</span>
            </div>
            <div className="bar-row">
              <span className="bar-label">화면 공유</span>
              <span className="bar-value">{sourceCounts.screen ?? 0}개</span>
            </div>
            <div className="bar-row">
              <span className="bar-label">직접 입력</span>
              <span className="bar-value">{sourceCounts.manual ?? 0}개</span>
            </div>
          </div>
        </div>
      </section>

      {presets.length > 0 ? (
        <section className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">저장된 프리셋</h2>
            </div>
          </div>
          <div className="card-body">
            <div className="bar-list">
              {presets.map((p) => (
                <div className="bar-row" key={p.id}>
                  <span className="bar-label">{p.name}</span>
                  <span className="bar-value">{formatDate(p.updatedAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
