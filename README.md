# Diski — ZZZ 디스크 OCR·분석 도구

Zenless Zone Zero의 디스크 상세 화면을 Windows 화면 캡처 또는 Android 후면 카메라로 읽고, 기존 Diski 계산기·프리셋·추천·기록 기능으로 전달하는 팬메이드 도구입니다.

- 화면에서 디스크 상세 패널 후보를 먼저 감지하고, 감지된 동안에만 OCR합니다.
- 슬롯, 레벨, 주옵션, 부옵션을 읽고 신뢰도와 `확인 필요` 항목을 표시합니다.
- 같은 디스크는 fingerprint로 중복 처리하지 않습니다.
- OCR 엔진과 한국어/영어 데이터가 앱에 포함되어 오프라인에서 동작합니다.
- 촬영 이미지는 서버로 전송하지 않습니다.
- 게임 메모리·계정 데이터는 읽지 않습니다.

## 바로 받기

최신 통합 릴리즈: [v.0.63](release/) (소스·문서·Android/Windows 프로젝트)

빌드 파일 다운로드: [GitHub Releases (최신 v0.6.2)](https://github.com/weps-nascar-10s/Diski/releases/tag/v0.6.2-downloads)

| 플랫폼 | 파일 | 다운로드 크기 | 설치 후 크기 (완전 압축 해제 기준) |
| --- | --- | --- | --- |
| Android APK (0.6.2) | [Diski-0.6.2-debug.apk](https://github.com/weps-nascar-10s/Diski/releases/download/v0.6.2-downloads/Diski-0.6.2-debug.apk) | 35 MB | 약 40 MB |
| Windows 설치형 (NSIS) | [Diski-0.6.2-setup.exe](https://github.com/weps-nascar-10s/Diski/releases/download/v0.6.2-downloads/Diski-0.6.2-setup.exe) | 180 MB | 약 410 MB |
| Windows 빌드 (zip) | [windows.zip](https://github.com/weps-nascar-10s/Diski/releases/download/v0.6.2-downloads/windows.zip) | 388 MB | 약 410 MB |
| Android 빌드 (zip) | [android.zip](https://github.com/weps-nascar-10s/Diski/releases/download/v0.6.2-downloads/android.zip) | 90 MB | — |
| Web 빌드 | dist/ | 44 MB | 44 MB |

Windows 파일은 코드 서명이 없어 SmartScreen이 경고할 수 있습니다. Android APK는 debug 서명이라 배포용이 아닙니다.

## 초보자 사용법 (5단계)

처음 실행하면 5단계 가이드가 자동으로 열립니다. 상단 `?` 버튼으로 언제든 다시 볼 수 있습니다.

1. **캐릭터 프리셋 만들기** — 홈에서 `캐릭터 목록에서 시작`을 누르고 캐릭터를 고릅니다. 기초 수치를 모르면 그대로 두세요.
2. **OCR 엔진 준비** — 왼쪽 메뉴 `카메라 OCR`에서 `OCR 엔진 불러오기`를 한 번 누릅니다. `OCR 엔진 준비됨`이 나오면 성공입니다.
3. **카메라 권한 허용** — `카메라 켜기`를 누르고 브라우저 권한 창에서 `허용`을 누릅니다. 후면 카메라가 기본입니다.
4. **디스크 촬영** — 게임에서 디스크 상세 화면을 엽니다. 화면의 네모 가이드 안에 주옵션과 부옵션이 크게 들어오게 맞춥니다.
5. **확인 후 적용** — `감시 시작`을 누릅니다. `확인 필요` 표시가 있으면 값을 직접 고친 뒤 `계산기에 적용`을 누릅니다.

### 카메라가 안 될 때

- **권한 거부** — 브라우저 설정에서 이 사이트의 카메라를 `허용`으로 바꾸고 새로고침합니다.
- **HTTPS 아님** — Android Chrome은 `https://` 주소에서만 카메라를 엽니다.
- **초점이 안 맞음** — 디스크를 20~30cm 거리에서 잡고, 밝은 곳에서 1~2초 멈춥니다.
- **그래도 안 됨** — `이미지 업로드`로 스크린샷을 넣거나, `텍스트로 분석`에 옵션을 직접 적습니다. 세 방법 모두 같은 계산기를 씁니다.

### Windows 사용법

1. `카메라 OCR`에서 캡처할 게임 창을 고릅니다.
2. `화면/창 공유 (Windows)`를 누르고 게임 창을 선택합니다.
3. `감시 시작`을 누릅니다. 디스크 상세 화면이 감지될 때만 OCR합니다.

### 결과 읽는 법

- **유효 명중** — 내 캐릭터 기준으로 쓸모 있는 부옵션 줄 수입니다. 목표보다 크면 좋습니다.
- **달성 확률** — 지금부터 목표까지 갈 추정 확률입니다. 공식 확률이 아닙니다.
- **복합 점수** — 0~100점 추정 점수입니다. 등급은 평가 프로필에서 바꿀 수 있습니다.
- **판정** — 계속 강화할지, 멈출지에 대한 참고 의견입니다.

## 개발

```bash
npm ci
npm run dev       # 웹 개발 서버
npm run build     # 타입체크 + 프로덕션 빌드
npm test          # 단위 테스트
```

- 공통 인식 엔진: `src/lib/recognition.ts`
- OCR 파서: `src/lib/ocr.ts`
- 레이아웃 크롭: `src/lib/ocrLayout.ts`
- 이미지 전처리: `src/lib/imagePrep.ts`
- OCR 화면: `src/screens/OcrScreen.tsx`
- Electron: `electron/main.cjs`, `electron/preload.cjs`, `electron/installer.nsi`
- Capacitor: `capacitor.config.ts`, `android/`

## 문서

- [플랫폼별 빌드·설치 안내](docs/PLATFORM.md)
- [테스트·인식 정확도 보고서](docs/TEST-REPORT.md)

## 현재 상태

- **OCR 인식률 개선**: 키보드/특수문자 잡음(# * ₩ < 등)을 제거하고, 의미 없는 줄은 버립니다. OCR 엔진과 한국어/영어 데이터는 앱에 포함되어 오프라인에서 동작합니다.
- **캐릭터 기본 수치 자동 입력**: 캐릭터를 선택하면 zzz.nanoka.cc 기준 60레벨 기본 수치와 추천 부옵션 가중치가 자동으로 입력됩니다. 엔진도 선택하면 엔진 기본 수치가 함께 적용됩니다.
- **프리셋 자동 전환**: OCR로 인식한 디스크의 세트가 현재 프리셋이 아닌 다른 프리셋에 속하면 해당 프리셋으로 자동 전환합니다.
- **화면/카메라 캡처 동의**: 최초 1회 동의 체크박스를 통해 동의한 뒤에만 시작됩니다. 촬영 이미지는 메모리에서만 처리되며 디스크에 저장하지 않습니다.
- **Windows NSIS 설치 프로그램**: `release/Diski-0.6.2-setup.exe`로 빌드 완료 (최신 릴리스). 0.6.4 소스는 저장소 main 브랜치에 있습니다. Windows PC에서 `npm run electron:build:win`으로 재빌드할 수 있습니다. portable 폴더(`release/win-unpacked`)도 빌드되어 있습니다.
- **Android**: 후면 카메라 방식입니다. Android MediaProjection 화면 공유는 이번 빌드에 포함하지 않았습니다.
- **iOS**: 네이티브 앱을 제공하지 않습니다. iOS 기기에서는 웹 버전(https://diski-net-wd40q1.freebuff.site)을 Safari에서 사용하세요.

## 남은 제한 사항

- 실제 ZZZ 화면과 실제 기기에서의 정확도·카메라·캡처 테스트는 아직 수행하지 못했습니다(사용자 PC/폰에서 검증 예정).
- 디스크 아이콘/종류를 분류하는 이미지 모델은 포함하지 않았습니다. 이름/종류는 OCR 기반입니다.
- Windows 파일은 코드 서명이 없어 SmartScreen이 경고할 수 있습니다.
- Android APK는 debug 서명이라 배포용이 아닙니다.

이 도구는 HoYoLAB/게임 계정과 연동하지 않으며, 표시되는 확률·기대값은 추정 모델입니다.
"