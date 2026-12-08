# Diski.net — ZZZ 디스크 OCR·분석 도구

Zenless Zone Zero의 디스크 상세 화면을 Windows 화면 캡처 또는 Android/iOS 후면 카메라로 읽고, 기존 Diski.net 계산기·프리셋·추천·기록 기능으로 전달하는 팬메이드 도구입니다.

- 화면에서 디스크 상세 패널 후보를 먼저 감지하고, 감지된 동안에만 OCR합니다.
- 슬롯, 레벨, 주옵션, 부옵션을 읽고 신뢰도와 `확인 필요` 항목을 표시합니다.
- 같은 디스크는 fingerprint로 중복 처리하지 않습니다.
- OCR 엔진과 한국어/영어 데이터가 앱에 포함되어 오프라인에서 동작합니다.
- 촬영 이미지는 서버로 전송하지 않습니다.
- 게임 메모리·계정 데이터는 읽지 않습니다.

## 바로 받기

| 플랫폼 | 파일 |
| --- | --- |
| Windows 설치형 | [Diski.net-0.5.0-setup.exe](release/Diski.net-0.5.0-setup.exe) |
| Windows portable | [Diski.net-0.5.0-portable.exe](release/Diski.net-0.5.0-portable.exe) |
| Android APK | [Diski.net-0.5.0-debug.apk](release/Diski.net-0.5.0-debug.apk) |
| iOS 프로젝트 | [ios/App/App.xcodeproj](ios/App/App.xcodeproj) |

Windows 파일은 서명되지 않아 SmartScreen 경고가 날 수 있습니다. Android APK는 debug 서명이라 배포용이 아닙니다. iOS는 macOS + Xcode에서 서명 후 빌드해야 합니다.

## 빠른 사용

1. 앱에서 `카메라 OCR`로 이동합니다.
2. **OCR 엔진 불러오기**를 누르고 상태가 `앱 내부`인지 확인합니다.
3. Windows는 게임 창을 선택한 뒤 **화면/창 공유 (Windows)**, Android/iOS는 **카메라 켜기**를 누릅니다.
4. **감시 시작**을 누릅니다. 디스크 상세 화면이 감지되면 자동으로 OCR합니다.
5. 결과의 신뢰도와 `확인 필요` 항목을 확인하고, 잘못된 값은 수정한 뒤 적용합니다.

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
- Capacitor: `capacitor.config.ts`, `android/`, `ios/`

## 문서

- [플랫폼별 빌드·설치 안내](docs/PLATFORM.md)
- [테스트·인식 정확도 보고서](docs/TEST-REPORT.md)

## 한계

- 실제 ZZZ 화면과 실제 기기에서의 정확도·카메라·캡처 테스트는 아직 수행하지 못했습니다.
- 디스크 아이콘/종류를 분류하는 이미지 모델은 포함하지 않았습니다. 이름/종류는 OCR 기반입니다.
- Android MediaProjection 화면 공유와 iOS ReplayKit은 이번 빌드에 포함하지 않았습니다.
- Windows 설치 프로그램은 이 Linux VM에서 `makensis`로 생성했으며, 실제 Windows 설치·제거 실행은 검증하지 못했습니다.
- iOS는 프로젝트와 권한 설정만 준비되어 있고, macOS/Xcode 빌드는 검증하지 못했습니다.

이 도구는 HoYoLAB/게임 계정과 연동하지 않으며, 표시되는 확률·기대값은 추정 모델입니다.
