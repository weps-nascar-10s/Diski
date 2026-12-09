import React, { useMemo, useState } from 'react';
import { Button, Card, Chip, Empty } from './ui';
import { findSetByName } from '../lib/catalog';
import { makePreset, makeSet } from '../lib/defs';
import { ELEMENT_COLOR, RECOMMENDATIONS, RECOMMEND_CHECKED_AT, type CharacterRecommendation } from '../lib/recommend';
import { getCharacterImage, getDiscSetImage, IMAGE_SOURCE, IMAGE_SOURCE_URL } from '../lib/images';
import { uid } from '../lib/util';
import { navigate } from '../lib/router';
import { useStore } from '../store/store';

const discThumb = './icon-64.png';

function Avatar({ rec, size = 34 }: { rec: CharacterRecommendation; size?: number }) {
  const color = ELEMENT_COLOR[rec.element] ?? '#8a93a6';
  const img = getCharacterImage(rec.id);
  if (img) {
    return (
      <img
        className="char-avatar"
        src={img}
        alt={rec.name}
        width={size}
        height={size}
        style={{ width: size, height: size, objectFit: 'cover', borderRadius: '50%', background: '#12161f' }}
        loading="lazy"
      />
    );
  }
  return (
    <span
      className="char-avatar"
      aria-hidden="true"
      style={{ width: size, height: size, background: `linear-gradient(145deg, ${color}, #12161f)`, fontSize: size * 0.42 }}
    >
      {rec.name.replace(/[「」]/g, '').slice(0, 1)}
    </span>
  );
}

export default function SystemRecommend() {
  const { data, upsertSet, upsertPreset, update, flash } = useStore();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(RECOMMENDATIONS[0]?.id ?? '');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/\s/g, '');
    if (!q) return RECOMMENDATIONS;
    return RECOMMENDATIONS.filter((r) => r.name.toLowerCase().replace(/\s/g, '').includes(q) || r.id.includes(q));
  }, [query]);

  const rec = RECOMMENDATIONS.find((r) => r.id === selectedId) ?? list[0] ?? RECOMMENDATIONS[0];
  if (!rec) return <Empty title="추천 데이터가 없습니다" desc="앱에 내장된 추천 목록을 읽지 못했습니다." />;

  const names = rec.builds.flatMap((b) => [b.four, ...(b.two ? [b.two] : [])]);
  const existing = (name: string) => data.sets.some((s) => s.name.trim() === name.trim());
  const matchedPreset = data.presets.find(
    (p) => p.name.trim().includes(rec.name) || rec.name.includes(p.name.trim()),
  );

  const addSets = () => {
    let added = 0;
    for (const name of names) {
      if (existing(name)) continue;
      const meta = findSetByName(name);
      upsertSet(makeSet(uid('set'), name, meta?.tags ?? []));
      added += 1;
    }
    flash(added > 0 ? `추천 세트 ${added}개를 내 세트 목록에 추가했습니다.` : '추천 세트가 이미 모두 등록되어 있습니다.');
  };

  const applyToPreset = () => {
    const ids = names
      .map((name) => {
        const found = data.sets.find((s) => s.name.trim() === name.trim());
        return found?.id ?? null;
      })
      .filter((id): id is string => !!id);
    if (ids.length === 0) {
      flash('먼저 “내 세트에 추가”를 누르세요.');
      return;
    }
    if (matchedPreset) {
      update((cur) => ({
        ...cur,
        presets: cur.presets.map((p) =>
          p.id === matchedPreset.id ? { ...p, setIds: Array.from(new Set([...p.setIds, ...ids])), updatedAt: Date.now() } : p,
        ),
      }));
      flash(`프리셋 “${matchedPreset.name}”에 추천 세트를 넣었습니다.`);
      return;
    }
    const created = makePreset(uid('pre'), rec.name);
    upsertPreset({ ...created, setIds: ids });
    flash(`“${rec.name}” 프리셋을 만들고 추천 세트를 넣었습니다.`);
  };

  const openInDamageCalc = () => {
    // 추천 세트를 내 세트에 추가하고 프리셋에 적용한 뒤, 데미지(강습) 계산기로 자동 이동합니다.
    const setIds: string[] = [];
    for (const name of names) {
      const found = data.sets.find((s) => s.name.trim() === name.trim());
      if (found) {
        setIds.push(found.id);
        continue;
      }
      const meta = findSetByName(name);
      const newId = uid('set');
      upsertSet(makeSet(newId, name, meta?.tags ?? []));
      setIds.push(newId);
    }
    if (matchedPreset) {
      update((cur) => ({
        ...cur,
        presets: cur.presets.map((p) =>
          p.id === matchedPreset.id
            ? { ...p, setIds: Array.from(new Set([...p.setIds, ...setIds])), updatedAt: Date.now() }
            : p,
        ),
        activePresetId: matchedPreset.id,
        disk: setIds[0] ? { ...cur.disk, setId: setIds[0] } : cur.disk,
      }));
    } else {
      const created = makePreset(uid('pre'), rec.name);
      upsertPreset({ ...created, setIds: setIds });
      update((cur) => ({ ...cur, disk: setIds[0] ? { ...cur.disk, setId: setIds[0] } : cur.disk }));
    }
    flash(`"${rec.name}" 프리셋과 추천 세트를 강습 계산기에 불러왔습니다. 이제 데미지를 계산하세요.`);
    navigate('damage');
  };

  return (
    <div className="stack">
      <Card
        title="시스템 자동 설정"
        subtitle="가이드 사이트의 캐릭터별 4+2 세트 추천을 앱에 미리 넣어 두었습니다. 캐릭터를 고르면 추천 세트와 출처가 나옵니다."
        right={<Chip tone="est">참고용</Chip>}
      >
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ maxWidth: 260 }}
            placeholder="캐릭터 이름 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="tiny muted">추천 {RECOMMENDATIONS.length}명 · 확인 {RECOMMEND_CHECKED_AT}</span>
        </div>

        <div className="rec-char-grid">
          {list.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`rec-char${r.id === rec.id ? ' active' : ''}`}
              onClick={() => setSelectedId(r.id)}
            >
              <Avatar rec={r} />
              <span className="rec-char-name">{r.name}</span>
              <span className="tiny muted">{r.element} · {r.role}</span>
            </button>
          ))}
        </div>
        {list.length === 0 && <p className="field-hint">검색 결과가 없습니다. 이름을 줄여서 다시 입력하세요.</p>}
      </Card>

      <Card
        title={`${rec.name} 추천 세트`}
        subtitle={`${rec.element} · ${rec.role} — 4세트 + 2세트 기준`}
        right={
          <span className="row" style={{ gap: 6 }}>
            <Avatar rec={rec} size={28} />
            <Chip tone="est">출처 표시</Chip>
          </span>
        }
      >
        <div className="stack">
          {rec.builds.map((b, i) => (
            <div className="rec-build" key={`${b.four}-${b.two ?? ''}`}>
              <div className="row-between">
                <strong>
                  {i === 0 ? '★ 1순위 · ' : `${i + 1}순위 · `}4세트 {b.four}
                  {b.two ? ` + 2세트 ${b.two}` : ''}
                </strong>
                <span className="chip">{b.two ? '4 + 2' : '4세트'}</span>
              </div>
              <div className="rec-set-row">
                <span className="rec-set">
                  <img src={getDiscSetImage(b.four) ?? discThumb} alt={b.four} width={26} height={26} loading="lazy" />
                  <span>
                    <b>{b.four}</b>
                    <span className="tiny muted"> 4세트</span>
                  </span>
                </span>
                {b.two && (
                  <span className="rec-set">
                    <img src={getDiscSetImage(b.two) ?? discThumb} alt={b.two} width={26} height={26} loading="lazy" />
                    <span>
                      <b>{b.two}</b>
                      <span className="tiny muted"> 2세트</span>
                    </span>
                  </span>
                )}
              </div>
              <p className="field-hint">{b.note}</p>
              <p className="tiny muted">
                출처:{' '}
                <a href={b.sourceUrl} target="_blank" rel="noreferrer noopener">
                  {b.source}
                </a>{' '}
                (확인 {RECOMMEND_CHECKED_AT})
              </p>
            </div>
          ))}

          <div className="btn-row">
            <Button variant="primary" size="sm" onClick={addSets}>
              내 세트에 추가
            </Button>
            <Button size="sm" onClick={applyToPreset}>
              {matchedPreset ? `프리셋 “${matchedPreset.name}”에 적용` : '새 프리셋으로 만들기'}
            </Button>
            <Button size="sm" variant="ghost" onClick={openInDamageCalc}>
              강습 계산기로 이동 (자동 입력)
            </Button>
          </div>

          <div className="hint-box">
            이 추천은 커뮤니티 가이드의 4+2 세트 조합을 정리한 참고 자료입니다. 세트 효과 수치와 발동 조건은 게임에서 직접
            확인하세요. 패치로 추천이 바뀔 수 있습니다. 캐릭터·세트 사진 출처: {IMAGE_SOURCE} ({IMAGE_SOURCE_URL}).
          </div>
        </div>
      </Card>
    </div>
  );
}
