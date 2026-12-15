# 프리셋 기능 이식용 파일 묶음

이 폴더는 Diski의 프리셋 기능만 뽑아 둔 것입니다.
다른 앱에서 3캐릭터 파티와 강습 점수 예측을 만들 때 출발점으로 쓰면 됩니다.

## 파일 역할
- `src/lib/types.ts`: 공통 타입. `Preset`, `PresetBuild`, `DiskState`, `Goals` 등
- `src/lib/account.ts`: 계정 저장소. 프리셋 CRUD, 불러오기, 내보내기, 정규화
- `src/lib/build.ts`: 빌드 생성과 정규화. 세트 자동 결정(`buildWithSets`)
- `src/lib/defs.ts`: 기본값, 슬롯별 주옵션, 부옵션 목록
- `src/lib/totalStats.ts`: 캐릭터 1명 총스탯 계산
- `src/lib/hits.ts`: 명중·성공 확률 계산
- `src/lib/myDisks.ts`: 디스크 저장 보조
- `src/lib/diskCompare.ts`: 디스크 비교
- `src/lib/catalog.ts`: 캐릭터·엔진·세트 카탈로그
- `src/lib/data/*.ts`: 캐릭터 기본 스탯, 세트 효과, 엔진 기본 스탯
- `src/screens/PresetTab.tsx`: 프리셋 화면 전체
- `src/components/CatalogPickers.tsx`: 캐릭터·엔진·세트 선택 창
- `src/components/ui.tsx`: 공통 UI 부품

## 3캐릭터 파티로 바꾸는 방법
1. `AccountPreset` 또는 `PresetBuild`를 3개 모아 `party` 배열을 만든다.
2. 각 멤버의 스탯은 `statsForBuild(member.build)`로 계산한다.
3. 파티 전체 예측값은 세 멤버의 스탯을 합산한다.
4. 강습 점수 예측은 `totalStats` 결과와 `hits.ts` 계산을 파티 단위로 다시 계산한다.

## 저장 키
- 계정 전체: `diski.account.v2`
- 손상된 저장값 보관: `diski.account.corrupt`
- 버린 프리셋 보관: `diski.presets.discarded`

## 주의
- 이 묶음은 Diski의 게임 데이터와 계산식을 포함한다.
- 다른 앱에 맞게 카탈로그와 계산식을 먼저 바꿔야 한다.
- UI는 `PresetTab.tsx`를 기준으로 줄이거나 다시 만들면 된다.