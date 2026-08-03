# AI 콘텐츠 스튜디오 설정

API 키는 프런트엔드에 전달되지 않으며 서버 프로세스의 환경 변수에서만 읽습니다.

| 환경 변수 | 용도 | 기본값 |
| --- | --- | --- |
| `GEMINI_API_KEY` | 문구와 카피라이팅 생성 | 필수 |
| `GEMINI_MODEL` | Gemini 모델 | `gemini-3.6-flash` |
| `POLLINATIONS_API_KEY` | 카드뉴스 이미지 생성 | 필수 |
| `POLLINATIONS_IMAGE_MODEL` | Pollinations 이미지 모델 | `flux` |
| `SHOTSTACK_API_KEY` | 숏폼 동영상 렌더 | 필수 |
| `SHOTSTACK_ENVIRONMENT` | Shotstack API 환경 | `stage` (`v1`도 가능) |
| `PROMHUB_PORT` | API 서버 포트 | `3000` |
| `PROMHUB_API_TARGET` | Vite 개발 프록시 대상 | `http://localhost:3000` |

PowerShell 실행 예시:

```powershell
$env:GEMINI_API_KEY = "..."
$env:POLLINATIONS_API_KEY = "..."
$env:SHOTSTACK_API_KEY = "..."
pnpm run server
```

프로덕션 Shotstack 렌더를 사용하려면 프로덕션 키와 함께 `SHOTSTACK_ENVIRONMENT=v1`을 설정합니다. 기본 `stage`는 개발 샌드박스입니다.

## API

- `GET /api/content-studio/config`: 키 노출 없이 제공자와 준비 상태 조회
- `POST /api/content-studio/copy`: Gemini로 게시물 초안 생성
- `POST /api/content-studio/card-news`: Pollinations.ai로 4:5 이미지 생성
- `POST /api/content-studio/short-form`: Shotstack 세로형 MP4 렌더 요청
- `GET /api/content-studio/short-form/:renderId`: Shotstack 렌더 상태 조회

저장 버튼은 생성 결과와 미디어 URL을 기존 `POST /api/posts`로 저장합니다. 저장된 콘텐츠는 기존 `GET /api/posts`에서 일반 게시물과 함께 불러옵니다.

카드뉴스 이미지는 생성 후 `data/generated-media`에도 저장됩니다. 브라우저 미리보기와 게시물 재조회는 PromHub의 같은 출처 URL을 사용하고, Shotstack에는 Pollinations 공개 HTTPS 원본을 전달합니다. 공개 원본은 Pollinations의 보존 정책에 따라 관리됩니다.
