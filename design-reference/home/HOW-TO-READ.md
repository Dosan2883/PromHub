# 이 폴더 읽는 법

| 파일 | 용도 |
|---|---|
| `README.md` | **구현 명세.** 모든 확정값이 여기 있다. |
| `home.reference.html` | 랜딩 + 홈 전체 시안 소스 |
| `auth.reference.html` | 로그인·회원가입 7개 상태 |
| `responsive.reference.html` | 모바일 390 / 태블릿 834 |
| `og-image.reference.html` | OG 이미지 1200×630 |
| `screenshots/01~09-state.png` | 홈 (랜딩 1장 + 로그인 후 8장) |
| `screenshots/01~07-auth-state.png` | 인증 7개 상태 |
| `screenshots/01~02-responsive.png` | 모바일 / 태블릿 |

`.reference.html` 파일은 브라우저로 직접 열어도 렌더되지 않는다(프로토타입 런타임 필요). **코드와 수치를 읽는 용도**이며, 화면 확인은 `screenshots/`를 본다.

동작하는 인터랙티브 데모(로그인 전환, 사진 슬라이드, 갤러리 탭, FAQ 아코디언, 폼 검증)는 별도 zip의 `* (standalone).html` 파일이다. 각 21MB로 대부분이 인라인 런타임이라 저장소에 넣지 않았다. **읽지 말고 브라우저로만 열어 볼 것.**
