# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

## Project context
2026 관광데이터 활용 공모전(지정과제 8번) 출품작 '루트허브(RouteHub)'.
지자체 홍보 담당자가 홍보물 1건을 등록하면 매체별 규격에 맞는 홍보물이
자동 생성되어 다채널로 배포되고, 성과를 한 화면에서 확인하는 앱.

## Stack
- Expo (React Native) + Expo Router + NativeWind
- 타깃 플랫폼: Android + Web (iOS는 범위에서 제외)
- 스타일링은 NativeWind className만 사용. StyleSheet 사용 금지
- 백엔드는 별도 담당자가 Node.js(Express) + Supabase로 작업 중

## Current phase
- 서버 미완성 상태이므로 프론트는 더미 데이터로 작업
- 외부 API 구성은 아직 확정 전이므로, API 호출 코드는 명시적 요청이 있을 때만 작성
- 디자인 시스템은 아직 확정 전. 별도 요청이 없으면 기본 스타일로 만들고
  디자인 디테일은 나중에 별도 단계에서 적용
- 모든 파일은 routehub 폴더 하위에 생성
