# 캐릭터·세트·엔진 데이터 갱신 절차 (Patch update)

Diski의 캐릭터·엔진·세트 데이터는 Zenless Zone Zero **3.4** 기준으로
`src/lib/data/`에 하드코딩되어 있습니다. 게임 패치마다 아래 절차로
갱신하세요.

## 1. 갱신 대상 파일

- `src/lib/data/characters.ts` (또는 동등 파일) — 캐릭터 목록, 속성, 특기, 진영, 기본 스탯.
- `src/lib/data/engines.ts` — 엔진 목록, 재련 옵션, 전용 엔진 표.
- `src/lib/data/sets.ts` — 디스크 세트 2세트/4세트 효과.
- `src/lib/data/icons/` — 캐릭터·엔진 아이콘 이미지.

## 2. 갱신 절차

1. 게임 패치 노트와 인게임 데이터를 확인합니다.
2. 신규/변경 캐릭터·엔진·세트를 위 파일에 추가/수정합니다.
3. 아이콘 이미지를 `src/lib/data/icons/`에 추가하고 import 경로를 갱신합니다.
4. `src/lib/build.ts`의 전용 엔진 표를 갱신합니다.
5. `npm run build`와 `npm test`를 실행해 타입·테스트를 확인합니다.
6. 버전을 올리고 (package.json, build.gradle, installer.nsi, release.yml, README, sw 캐시) 커밋·태그합니다.

## 3. 주의

- 캐릭터 데이터는 게임사 자산이므로 `NOTICE.md`의 라이선스 안내를 따릅니다.
- 아이콘 누락 시 `?`로 표시될 수 있습니다 (README 참고).