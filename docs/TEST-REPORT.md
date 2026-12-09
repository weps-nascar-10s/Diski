# Diski 테스트·인식 정확도 보고서

측정일: 2026-12-08  
환경: Linux x64 클라우드 VM, Node v24.22.1, npm 11.19.1, Chromium 기반 Freebuff 브라우저

## 1. 요약

- TypeScript 빌드, 전체 단위 테스트, 웹 프로덕션 빌드가 통과했습니다.
- Android debug APK를 실제로 빌드하고 서명·매니페스트·OCR 자산 포함을 확인했습니다.
- Windows `win-unpacked`, portable EXE, NSIS 설치형 EXE를 실제로 생성했습니다.
- 브라우저에서 로컬 OCR 엔진이 `앱 내부`로 로드되는 것을 확인했습니다.
- 합성 디스크 상세 화면 1장으로 OCR 파이프라인을 실행했습니다. 7개 필드 중 6개가 정확했고(85.7%), 1개는 `2.4%`가 `2`로 잘렸습니다.
- 실제 ZZZ 화면, 실제 Android/iOS 기기, Windows 실행, iOS Xcode 빌드는 이 환경에서 검증하지 못했습니다.

## 2. 자동 검증

| 항목 | 명령 | 결과 |
| --- | --- | --- |
| TypeScript | `npx tsc -b` | 통과 (exit 0) |
| 단위 테스트 | `npx vitest run` | 12개 파일, 128개 테스트 통과 |
| 프로덕션 빌드 | `npm run build` | 통과, 625.76kB JS 청크 경고만 있음 |
| 공통 엔진 테스트 | `npx vitest run src/lib/recognition.test.ts` | 7개 통과 |
| Android 동기화 | `npx cap sync android` | 통과 |
| Android 빌드 | `./gradlew assembleDebug --no-daemon` | `BUILD SUCCESSFUL in 24s` |
| Android 서명 | `apksigner verify --print-certs` | debug 인증서 `CN=Android Debug` 확인 |
| Windows 패키징 | `npx electron-builder --win --dir` | 통과 |
| Windows portable | `npx electron-builder --win portable --x64 --config.compression=store` | 통과, 409MB |
| Windows NSIS | `makensis electron/installer.nsi` | 통과, 179MB |

### Android APK 확인

- 패키지: `net.diski.app`
- versionCode 6, versionName 0.6.1
- minSdk 23, targetSdk 35
- 권한: `INTERNET`, `CAMERA` (autofocus feature 포함)
- OCR 자산: `assets/public/ocr/kor.traineddata`, `eng.traineddata`, `tesseract-core-simd-lstm.wasm`, `tesseract-core-simd-lstm.wasm.js`, `worker.min.js`, `tesseract.esm.min.js` 포함
- 서명: debug 인증서. 배포용 release 서명은 아님.

### Windows 산출물 확인

- 설치 프로그램은 NSIS 3.12로 `release/win-unpacked`를 직접 패키징했습니다.
- `7za l`/`7za t`로 설치 프로그램 안에 `Diski.exe`, `resources/app.asar`, 75개 파일이 포함되고 무결성 검사가 통과하는 것을 확인했습니다.
- `win-unpacked/Diski.exe`는 240MB, 실행 폴더 전체는 409MB이며, OCR 자산을 포함한 `dist`가 asar에 들어 있습니다.
- 코드 서명이 없어 Windows SmartScreen 경고가 예상됩니다.
- **설치 프로그램을 실제 Windows에서 실행해 설치·실행·제거까지 확인하지는 못했습니다.**

## 3. 브라우저 로컬 OCR 검증

`/#/ocr`에서 **OCR 엔진 불러오기**를 실행한 결과:

```text
OCR 엔진 준비 완료 (언어: kor+eng, 앱 내부). 이미지는 기기 안에서만 처리됩니다.
```

초기 검증에서는 로컬 엔진이 CDN으로 폴백됐습니다. 원인은 Tesseract가 선택하는 SIMD-LSTM 코어의 로더 파일 `tesseract-core-simd-lstm.wasm.js`가 `public/ocr`에 빠져 있었기 때문입니다. 같은 5.1.1 버전의 로더를 추가한 뒤 `앱 내부` 로드로 바뀌었습니다.

또한 OCR 파서에 현재 계산기의 주옵션을 미리 넘겨, 실제 화면의 주옵션과 다를 때 부옵션 한 줄이 “주옵션 중복”으로 버려지는 문제를 발견했습니다. OCR 경로에서는 주옵션을 화면에서 직접 읽도록 수정한 뒤, 같은 합성 이미지에서 부옵션 4줄이 모두 인식됐습니다.

## 4. 합성 이미지 인식 결과

실제 게임 스크린샷 대신, 브라우저 Canvas로 1600×900 어두운 UI와 오른쪽 상세 패널을 만들고 다음 값을 그려 테스트했습니다.

- `4번`
- `+15`
- `치명타 피해 48%`
- `치명타 확률 2.4%`
- `공격력 19`
- `관통 9`
- `방어력 23`

최종 OCR 결과:

| 필드 | 기대값 | 인식값 | 판정 |
| --- | --- | --- | --- |
| 슬롯 | 4 | 4 | 정확 |
| 레벨 | +15 | +15 | 정확 |
| 주옵션 | 치명타 피해 48% | 치명타 피해 48 | 정확 (단위 표시 제외) |
| 부옵션 1 | 치명타 확률 2.4% | 치명타 확률 2 (95%) | 값 잘림 |
| 부옵션 2 | 공격력 19 | 공격력 19 (96%) | 정확 |
| 부옵션 3 | 관통 9 | 관통 9 (96%) | 정확 |
| 부옵션 4 | 방어력 23 | 방어력 23 (96%) | 정확 |

- 필드 단위 정확도: **6/7 = 85.7%**
- 엔진 전체 신뢰도: **73%**
- 상태: **확인 필요** (값이 잘린 부옵션 때문에 자동 확정하지 않음)
- 중복 방지: 동일 fingerprint는 새 이력으로 추가되지 않음

이 결과는 합성 이미지 1장에 대한 파이프라인 검증입니다. 실제 게임 UI, 카메라 흔들림, 반사광, 모니터 주사율, 해상도/UI 배율에 대한 일반적인 정확도로 해석하면 안 됩니다.

## 5. 실제로 확인하지 못한 항목

다음은 환경 제약으로 완료하지 못했으며, 완료로 보고하지 않습니다.

- 실제 ZZZ 디스크 상세 화면 샘플로 한 정확도 측정
- Android 실제 기기에서 카메라 권한, 후면 카메라, 초점, 손전등, 발열, 배터리 테스트
- Android 에뮬레이터/ADB 설치·실행 테스트
- Windows 실제 PC에서 창 선택, 화면 캡처, 결과 창, 설치·제거 테스트
- iOS 실제 기기 또는 시뮬레이터에서 Xcode 빌드·카메라 권한 테스트
- Android MediaProjection 화면 공유 구현(검토만 수행)
- iOS ReplayKit 화면 방송 구현(검토만 수행)
- 디스크 아이콘/종류 이미지 분류 모델(학습 데이터 없음)
- 코드 서명·공증(Adobe/Apple/Windows 인증서 없음)

## 6. 정확도 개선 우선순위

1. 실제 ZZZ 상세 화면 20~50장을 수집해 필드별 정확도와 신뢰도 임계값을 재측정합니다.
2. `치명타 확률 2.4%`처럼 소수점이 잘리는 경우를 줄이도록 상세 패널 크롭 배율·전처리·PSM을 조정합니다.
3. 슬롯 번호가 게임 UI에 표시되지 않는 경우를 확인하고, 주옵션·세트 정보로 슬롯을 추정할지 정책을 정합니다(현재는 계산기 값 임시 사용 + 경고).
4. 실제 카메라 프레임으로 `analyzeFramePixels` 임계값을 보정합니다.
5. 디스크 아이콘 분류를 추가하려면 아이콘 라벨 데이터와 기기 내 추론 모델이 필요합니다.

## 7. 0.6.2 출시 검사 (2026-12-09)

### 자동 검사 결과

| 검사 | 방법 | 결과 |
|---|---|---|
| 타입 검사 | `npx tsc -b` | 통과 (오류 0) |
| 단위 테스트 | `npx vitest run` | 25개 파일 · 260개 통과 |
| 디스크 0→15강 500개 | `src/lib/release.test.ts` · 6단계 × 500 = 3,000회 | 줄 수·롤 상한·중복·주옵션 충돌·검증 오류 0건, 정리 멱등, 점수 0~100 |
| 강습 피해 500건 | 시트 샘플 + 무작위 500건 | 올림 규칙, 스킬 계수 2배 선형성, 방어 계수 0~1, 시트 기준값 4,194,127 재현 |
| 캐릭터 비교 | 같은 명중 횟수의 치명형/이상형 디스크 | 각 캐릭터 성향에 맞는 디스크가 더 높은 점수 |
| UI 충돌 | 배포 사이트 14개 화면 이동 | 콘솔 오류 0건, 페이지 오류 0건 |
| 오프라인 OCR | 외부 요청 전부 차단 후 엔진 불러오기 | `준비 완료 (언어: kor, 앱 내부)` |
| APK | `aapt dump badging` | `net.diski.app`, versionCode 7, versionName 0.6.2, label Diski, CAMERA 권한 |
| APK 서명 | `apksigner verify` | debug 서명 정상 |

### 이번 검사로 확인하지 못한 것

- 실제 Android 기기에서 카메라 권한·후면 카메라·실제 ZZZ 화면 인식.
- Google 스프레드시트와 임의 입력 500건의 1:1 대조. 시트 원본을 이 환경에서 열 수 없어, 시트에서 옮긴 기준값 4건과 계산 규칙만 검증했습니다.
- 캐릭터·세트 사진. 외부 위키/가이드 사이트가 이 환경에서 403으로 막혀, 이니셜 아바타와 작은 디스크 이미지로 대신했습니다.
- Windows 설치 파일 재빌드와 실제 실행.
- iOS 빌드와 실제 기기 실행.
