# PromHub

PromHub는 AI로 게시물 문구, 카드뉴스 이미지, 숏폼 동영상을 만들고 결과를 로컬 서버에 저장하는 TypeScript 프로젝트입니다. Vite 기반 웹 화면, Node.js HTTP API, 명령줄 도구가 같은 `data/posts.json` 파일을 사용합니다.

## 구현된 기능

### AI 콘텐츠 스튜디오

- 주제, 독자, 채널, 말투, 목표를 입력해 게시물 초안을 자동으로 생성합니다.
- 문구 및 카피라이팅에는 Gemini를 사용합니다.
  - 제목, 본문, 해시태그, 카드뉴스 제작 프롬프트, 15초 숏폼 대본을 구조화된 데이터로 생성합니다.
  - 기본 모델은 `gemini-3.6-flash`이며 환경 변수로 변경할 수 있습니다.
- 카드뉴스 이미지 제작에는 Pollinations.ai를 사용합니다.
  - 4:5 비율의 카드뉴스 이미지를 생성합니다.
  - 생성된 이미지 파일은 `data/generated-media`에 보관해 웹 미리보기와 게시물 재조회에 사용합니다.
  - Shotstack에는 외부에서 접근 가능한 Pollinations 공개 HTTPS 원본을 전달합니다.
- 숏폼 동영상 제작에는 Shotstack Edit API를 사용합니다.
  - 카드뉴스 이미지와 Gemini 대본으로 15초 분량의 9:16 MP4 렌더를 요청합니다.
  - 렌더 상태를 주기적으로 조회하고 완료된 동영상을 웹에서 재생합니다.
  - 렌더 실패 시 Shotstack이 반환한 실제 오류 메시지를 화면에 표시합니다.
- 생성된 글은 사용자가 제목과 본문을 수정한 후 기존 게시물 API로 저장할 수 있습니다.
- 저장 데이터에는 Gemini 모델, 원 주제, 해시태그, 카드뉴스 프롬프트, 숏폼 대본 및 생성된 미디어 정보가 포함됩니다.
- 저장 완료 후 게시물 목록을 자동으로 갱신합니다.

생성 순서:

```text
Gemini로 글 만들기
→ Pollinations.ai로 카드뉴스 만들기
→ 이미지 로딩 확인
→ Shotstack으로 숏폼 만들기
→ 서버에 저장하기
```

### 웹 게시물 화면

- 서버에 저장된 게시물을 최신순으로 조회합니다.
- 페이지당 10개의 게시물을 표시하고 이전·다음 페이지로 이동합니다.
- 새로고침 버튼으로 현재 페이지를 다시 불러옵니다.
- 카드에서 제목, 작성자, 저장 시각, 본문 미리보기를 표시합니다.
- **자세히 보기**를 누르면 전체 본문을 대화 상자로 확인할 수 있습니다.
- 로딩, 빈 목록, API 연결 오류 상태를 별도로 표시합니다.
- 게시물 텍스트를 HTML로 이스케이프해 화면 렌더링 시 삽입되는 마크업을 방지합니다.

### 게시물 API

- `GET /api/posts?page=1&limit=10`으로 게시물을 페이지 단위로 반환합니다.
  - 기본값은 `page=1`, `limit=10`입니다.
  - `limit`의 최대값은 100입니다.
  - 응답에는 `posts`, `page`, `totalPages`, `totalItems`가 포함됩니다.
- `POST /api/posts`로 새 게시물을 등록합니다.
  - `title`, `content`, `author`는 비어 있지 않은 문자열이어야 합니다.
  - UUID와 ISO 8601 저장 시각이 자동으로 생성됩니다.
- 데이터는 `data/posts.json`에 저장되며, 임시 파일을 만든 뒤 교체하는 방식으로 저장합니다.
- 웹 개발 서버(`http://127.0.0.1:5173`)의 API 호출을 위한 CORS와 `OPTIONS` 요청을 지원합니다.

요청 예시:

```bash
curl -X POST http://127.0.0.1:3000/api/posts \
  -H "Content-Type: application/json" \
  -d '{"title":"첫 게시물","content":"PromHub에 등록한 내용입니다.","author":"홍길동"}'
```

### AI 콘텐츠 스튜디오 API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/content-studio/config` | API 키를 노출하지 않고 제공자, 모델, 연결 준비 상태 조회 |
| `POST` | `/api/content-studio/copy` | Gemini 게시물 초안 생성 |
| `POST` | `/api/content-studio/card-news` | Pollinations.ai 카드뉴스 이미지 생성 및 미디어 저장 |
| `POST` | `/api/content-studio/short-form` | Shotstack 숏폼 렌더 요청 |
| `GET` | `/api/content-studio/short-form/:renderId` | Shotstack 렌더 상태와 실패 사유 조회 |
| `GET` | `/api/content-studio/media/:fileName` | 서버에 저장된 생성 이미지 조회 |

### 터미널 도구

- `pnpm run posts`로 저장된 모든 게시물을 최신순으로 출력합니다.
- `pnpm run posts -- add "제목" "내용" "작성자"`로 터미널에서 게시물을 등록합니다.

## 기술 구성

- TypeScript
- Vite 6
- Node.js 내장 HTTP 서버 및 파일 시스템 API
- JSON 파일 기반 로컬 저장소
- Gemini Generate Content API
- Pollinations.ai Images 및 Media API
- Shotstack Edit API
- pnpm

## 실행 환경

PromHub는 브라우저에서 실행되는 웹 앱입니다. Vite 개발 서버가 웹 화면을 제공하고, 별도의 Node.js API 서버가 게시물 데이터를 처리합니다. Electron, React Native 등의 네이티브 데스크톱·모바일 앱은 현재 구현되어 있지 않습니다.

## 실행 방법

Node.js와 pnpm이 설치되어 있어야 합니다.

### API 환경 변수

API 키는 프런트엔드로 전달되지 않으며 Node.js 서버 프로세스에서만 읽습니다.

| 환경 변수 | 용도 | 기본값 |
| --- | --- | --- |
| `GEMINI_API_KEY` | Gemini 문구 및 카피라이팅 생성 | 필수 |
| `GEMINI_MODEL` | Gemini 모델 | `gemini-3.6-flash` |
| `POLLINATIONS_API_KEY` | Pollinations 이미지 생성 및 미디어 업로드 | 필수 |
| `POLLINATIONS_IMAGE_MODEL` | Pollinations 이미지 모델 | `flux` |
| `SHOTSTACK_API_KEY` | Shotstack 동영상 렌더 | 필수 |
| `SHOTSTACK_ENVIRONMENT` | Shotstack API 환경 | `stage` (`v1` 사용 가능) |
| `PROMHUB_PORT` | Node.js API 서버 포트 | `3000` |
| `PROMHUB_API_TARGET` | Vite 개발 프록시 대상 | `http://localhost:3000` |

PowerShell에서 현재 터미널 세션에 키를 설정하는 예시:

```powershell
$env:GEMINI_API_KEY = "..."
$env:POLLINATIONS_API_KEY = "sk_..."
$env:SHOTSTACK_API_KEY = "..."
$env:SHOTSTACK_ENVIRONMENT = "stage"
```

환경 변수는 서버가 시작될 때 읽습니다. 값을 추가하거나 변경했다면 실행 중인 서버를 종료한 후 같은 터미널에서 다시 시작해야 합니다. PowerShell의 `$env:`로 설정한 값은 해당 터미널을 닫으면 사라집니다.

연결 준비 상태 확인:

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/content-studio/config
```

각 제공자의 `ready` 값이 `True`인지 확인합니다. 이 응답에는 실제 API 키가 포함되지 않습니다.

### 서버와 웹 실행

```bash
pnpm install
pnpm run server
```

별도 터미널에서 웹 개발 서버를 실행합니다.

```bash
pnpm run dev
```

브라우저에서 Vite가 표시한 주소(기본값 `http://localhost:5173`)를 엽니다. 개발 서버는 `/api` 요청을 `http://localhost:3000`의 API 서버로 전달합니다.

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `pnpm run dev` | Vite 개발 서버 실행 |
| `pnpm run build` | 웹 TypeScript 검사 및 프로덕션 빌드 |
| `pnpm run server` | API 서버 컴파일 및 실행 |
| `pnpm run posts` | 저장된 게시물 목록 출력 |
| `pnpm run posts -- add "제목" "내용" "작성자"` | 터미널에서 게시물 등록 |
| `pnpm run preview` | 빌드 결과 미리보기 |

## 프로젝트 구조

```text
src/features/post-feed/  웹 게시물 목록 기능과 API 클라이언트
src/features/content-studio/ AI 콘텐츠 생성 화면과 API 클라이언트
server/features/content-studio/ AI 제공자 연동, 미디어 저장 및 API 라우트
server/                  게시물 REST API 서버와 콘텐츠 스튜디오 연결점
cli/                     게시물 조회·등록 명령줄 도구
data/posts.json          실행 중 생성되는 게시물 데이터 (Git 제외)
data/generated-media/    생성된 카드뉴스 이미지 파일 (Git 제외)
```

## 문제 해결

### API 키를 설정했지만 `ready`가 `False`인 경우

- 환경 변수 이름이 정확한지 확인합니다.
- 환경 변수를 설정한 터미널과 서버를 실행한 터미널이 같은지 확인합니다.
- Windows 사용자 환경 변수나 `setx`로 등록했다면 새 터미널을 열어 서버를 다시 실행합니다.

### Pollinations에서 `Insufficient balance`가 표시되는 경우

API 키 인증에는 성공했지만 계정 잔액 또는 키별 Pollen 예산이 부족한 상태입니다. Pollinations 계정의 Pollen을 충전하거나 API 키의 `pollenBudget`을 확인해야 합니다.

### Shotstack 숏폼 버튼이 비활성화된 경우

숏폼 제작은 카드뉴스 이미지가 브라우저에서 정상적으로 로딩된 뒤 활성화됩니다. Gemini 초안과 Pollinations 카드뉴스 생성을 먼저 완료해야 합니다.

Shotstack의 `stage` 키는 `SHOTSTACK_ENVIRONMENT=stage`에서, 프로덕션 키는 `SHOTSTACK_ENVIRONMENT=v1`에서 사용해야 합니다.

## 현재 범위

게시물의 AI 생성, 등록, 조회와 이미지·숏폼 제작을 지원합니다. 게시물 수정·삭제, 사용자 인증, 원격 데이터베이스, 영구 외부 미디어 보관은 아직 구현되어 있지 않습니다. 외부 AI 호출에는 각 제공자의 잔액, 사용량 제한 및 보존 정책이 적용됩니다.
