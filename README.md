# PromHub

PromHub는 AI로 게시물 문구, 카드뉴스 이미지, 숏폼 동영상을 만들고 결과를 로컬 서버에 저장하는 TypeScript 프로젝트입니다. Vite 기반 웹 화면, Node.js HTTP API, 명령줄 도구가 같은 `data/posts.json` 파일을 사용합니다.

## 구현된 기능

### AI 콘텐츠 스튜디오

- 주제, 독자, 채널, 말투, 목표를 입력해 게시물 초안을 자동으로 생성합니다.
- 문구 및 카피라이팅에는 Gemini를 사용합니다.
  - 제목, 본문, 해시태그, 카드뉴스 제작 프롬프트, 15초 숏폼 대본을 구조화된 데이터로 생성합니다.
  - 기본 모델은 `gemini-3.6-flash`이며 환경 변수로 변경할 수 있습니다.
- 카드뉴스 이미지 제작에는 Pollinations.ai를 사용합니다.
  - 2048×2048 정사각형 카드뉴스 이미지를 생성합니다.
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

### 모바일 웹앱

- 기존 TypeScript 웹 코드를 그대로 사용해 Android와 iPhone 화면에서 실행합니다.
- 작은 화면에서는 입력 폼, 미디어 미리보기, 게시물 목록을 한 열로 배치합니다.
- iPhone의 노치와 홈 인디케이터를 포함한 모바일 안전 영역을 지원합니다.
- 입력 요소의 자동 확대를 방지하고 터치 버튼 영역을 모바일 크기로 확장합니다.
- PWA 매니페스트와 TypeScript 서비스 워커를 포함합니다.
- HTTPS 환경에서는 홈 화면 설치와 독립 실행 화면을 지원합니다.
- 앱 셸과 정적 파일은 오프라인 캐시에 저장하지만, AI 생성 및 게시물 API는 네트워크 연결이 필요합니다.
- 네트워크 연결이 끊기면 화면 하단에 오프라인 상태를 표시합니다.

### Android·iOS 네이티브 앱

- `mobile/`에 Expo SDK 54 기반 React Native 앱을 별도 워크스페이스로 제공합니다.
- 모든 직접 작성 앱 코드는 TypeScript와 TSX로 구성됩니다.
- 네이티브 WebView에서 기존 PromHub 웹 화면과 AI 콘텐츠 기능을 그대로 사용합니다.
- Android 하드웨어 뒤로가기와 iOS 뒤로가기 제스처를 지원합니다.
- 당겨서 새로고침, 네이티브 로딩 화면, 연결 오류와 다시 연결 기능을 제공합니다.
- PromHub 이외의 외부 링크는 기기의 기본 브라우저로 엽니다.
- API 키는 앱에 포함하지 않고 기존 Node.js 서버 환경 변수에서만 관리합니다.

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

### 한국관광공사 관광 데이터

- `한국관광공사_관광사진 정보_GW`에서 포토코리아 관광사진을 목록·키워드 검색으로 불러옵니다.
- `한국관광공사_관광지 오디오 가이드정보_GW`에서 오디(Odii)의 한국어 음원, 대본과 관광지 이미지를 불러옵니다.
- 관광 데이터 화면에서 `관광사진`과 `오디오 가이드` 탭을 독립적으로 사용할 수 있습니다.
- 두 OpenAPI 키는 서버에서만 사용하며 브라우저와 Expo 앱에는 노출하지 않습니다.
- 공공데이터포털에서 두 API를 각각 활용신청한 뒤 발급된 키를 별도 환경변수로 등록해야 합니다.

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/tourism-data/config` | 관광사진·오디오 API의 개별 연결 준비 상태 조회 |
| `GET` | `/api/tourism-data/photos` | 관광사진 목록·지역·키워드 검색 및 페이지 조회 |
| `GET` | `/api/tourism-data/audio-guides` | 오디오 가이드 목록·지역·키워드 검색 및 페이지 조회 |

### 실제 SNS 계정 연결과 성과 리더보드

- 홍보물 제작 계정은 Instagram 전문 계정, YouTube 채널, Facebook 페이지, X 계정을 공식 OAuth 화면에서 연결할 수 있습니다.
- OAuth 액세스·갱신 토큰은 브라우저 응답에 포함하지 않고 `data/social-connections.json`에 AES-256-GCM으로 암호화해 저장합니다.
- 계정 연결 후 리더보드는 각 플랫폼 API에서 조회수·좋아요·구독자(팔로워)를 가져옵니다. 직접 게시한 글의 원격 ID로 게시물별 누적 조회수·좋아요도 조회해 날짜별 스냅샷으로 저장하고, 누적값의 전일 대비 증가분을 실제 관측일의 그래프에 반영합니다. 첫 수집값도 게시일로 추정하지 않고 수집일에 표시합니다.
- 기간별 채널 성과를 합산할 때 Instagram·Facebook의 `paging.next`와 X의 `meta.next_token`을 끝까지 따라가므로 한 페이지 최대 100건을 넘는 게시물도 포함합니다.
- 게시물 성과 동기화는 서버 시작 시와 성과 화면 조회 시 실행되며, 서버가 계속 실행 중이면 매일 00:10 UTC(한국 시각 09:10)에 다시 실행됩니다. 최근 370일 스냅샷을 보관합니다.
- 콘텐츠 스튜디오의 배포 단계는 연결 계정에 실제 게시합니다. Instagram 피드·스토리, YouTube 쇼츠 영상, Facebook 페이지 이미지/본문, X 본문 게시를 지원합니다.
- Instagram과 Facebook이 가져갈 이미지는 브라우저에서 채널 규격 JPEG로 만든 뒤 PromHub의 공개 HTTPS 미디어 주소에 저장합니다. `PROMHUB_PUBLIC_API_ORIGIN`이 실제 HTTPS 주소여야 합니다.
- YouTube 커뮤니티 게시물과 카카오톡 채널은 공개 생성 API가 없어 파일 준비·수동 업로드로 남습니다. X는 현재 본문만 자동 게시합니다.
- 연결 해제 시 공급자 토큰 철회를 시도한 뒤 로컬 토큰과 해당 플랫폼의 계정·게시물 스냅샷을 삭제합니다.
- Instagram은 전문(비즈니스 또는 크리에이터) 계정, Facebook은 관리 권한이 있는 페이지가 필요합니다. X API는 개발자 프로젝트의 사용 요금제와 엔드포인트 권한에 따라 성과 조회가 제한될 수 있습니다.
- 기존 연결 토큰에는 게시 권한이 없으므로 이 기능 배포 후 계정 관리에서 한 번 다시 연결해야 합니다. 요청 권한은 Instagram `instagram_business_content_publish`, Google `youtube.upload`, Facebook `pages_manage_posts`, X `tweet.write`입니다.

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/leaderboard` | 연결 계정의 실제 성과와 계정 설정 상태 조회 |
| `GET` | `/api/leaderboard/connections/:platform/authorize` | OAuth 인증 주소 생성 |
| `GET` | `/api/leaderboard/connections/:platform/callback` | 공급자 OAuth 콜백 처리 |
| `DELETE` | `/api/leaderboard/connections/:platform` | 토큰 철회 및 연결 정보 삭제 |
| `PATCH` | `/api/posts/:postId/deployment` | 선택 채널 실제 게시 및 채널별 결과 저장 |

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
- 한국관광공사 관광사진 정보 OpenAPI
- 한국관광공사 관광지 오디오 가이드정보 OpenAPI
- pnpm

## 실행 환경

PromHub는 브라우저에서 실행되는 웹 앱입니다. Vite 개발 서버가 웹 화면을 제공하고, 별도의 Node.js API 서버가 게시물 데이터를 처리합니다. Electron, React Native 등의 네이티브 데스크톱·모바일 앱은 현재 구현되어 있지 않습니다.

## 실행 방법

Node.js와 pnpm이 설치되어 있어야 합니다.

### API 환경 변수

관광공사와 생성 제공자 API 키는 프런트엔드로 전달되지 않으며 Node.js 서버 프로세스에서만 읽습니다.
네이버 지도 `ncpKeyId`는 브라우저용 공개 식별자라 지도 SDK를 불러올 때 프런트엔드로 전달됩니다.

| 환경 변수 | 용도 | 기본값 |
| --- | --- | --- |
| `GEMINI_API_KEY` | Gemini 문구 및 카피라이팅 생성 | 필수 |
| `GEMINI_MODEL` | Gemini 모델 | `gemini-3.6-flash` |
| `OPENAI_API_KEY` | OpenAI(GPT) 문구 생성 | 필수 |
| `OPENAI_MODEL` | OpenAI 모델 | `gpt-5` |
| `ANTHROPIC_API_KEY` | Anthropic(Claude) 문구 생성 | 필수 |
| `ANTHROPIC_MODEL` | Anthropic 모델 | `claude-sonnet-5` |
| `POLLINATIONS_API_KEY` | Pollinations 이미지 생성 및 미디어 업로드 | 필수 |
| `POLLINATIONS_IMAGE_MODEL` | Pollinations 이미지 모델 | `flux` |
| `SHOTSTACK_API_KEY` | Shotstack 동영상 렌더 | 필수 |
| `SHOTSTACK_ENVIRONMENT` | Shotstack API 환경 | `stage` (`v1` 사용 가능) |
| `TOURISM_PHOTO_API_KEY` | 한국관광공사 관광사진 정보_GW 인증키 | 필수 |
| `TOURISM_AUDIO_API_KEY` | 한국관광공사 관광지 오디오 가이드정보_GW 인증키 | 필수 |
| `TOURISM_INFO_API_KEY` | 사진명·촬영지로 관광지 상세와 좌표를 조회하는 국문 관광정보 서비스 인증키 | 미설정 시 `TOURISM_PHOTO_API_KEY` 사용 |
| `PROMHUB_NAVER_MAP_NCP_KEY_ID` | 사진 상세의 NAVER Maps JavaScript API 공개 `ncpKeyId` | 지도 삽입 시 필수 |
| `PORT` | Azure App Service 등 호스팅 환경이 제공하는 서버 포트 | 미설정 시 `PROMHUB_PORT` 사용 |
| `PROMHUB_PORT` | Node.js API 서버 포트 | `3000` |
| `PROMHUB_HOST` | Node.js 서버 바인딩 주소 | `0.0.0.0` |
| `PROMHUB_ALLOWED_ORIGIN` | API 응답에 허용할 프런트엔드 Origin | `http://127.0.0.1:5173` |
| `PROMHUB_PUBLIC_API_ORIGIN` | SNS 개발자 콘솔에 등록할 외부 API Origin | `http://127.0.0.1:3000` |
| `PROMHUB_OAUTH_FRONTEND_ORIGIN` | SNS 인증 완료 후 이동할 프런트엔드 Origin | 미설정 시 `PROMHUB_ALLOWED_ORIGIN` |
| `PROMHUB_SOCIAL_TOKEN_SECRET` | 저장되는 SNS 토큰 암호화 키 | 실제 연결 시 필수 |
| `PROMHUB_INSTAGRAM_CLIENT_ID` | Instagram Login 앱 ID | Instagram 연결 시 필수 |
| `PROMHUB_INSTAGRAM_CLIENT_SECRET` | Instagram Login 앱 Secret | Instagram 연결 시 필수 |
| `PROMHUB_YOUTUBE_CLIENT_ID` | Google OAuth 웹 클라이언트 ID | YouTube 연결 시 필수 |
| `PROMHUB_YOUTUBE_CLIENT_SECRET` | Google OAuth 웹 클라이언트 Secret | YouTube 연결 시 필수 |
| `PROMHUB_FACEBOOK_CLIENT_ID` | Meta 앱 ID | Facebook 연결 시 필수 |
| `PROMHUB_FACEBOOK_CLIENT_SECRET` | Meta 앱 Secret | Facebook 연결 시 필수 |
| `PROMHUB_X_CLIENT_ID` | X OAuth 2.0 Client ID | X 연결 시 필수 |
| `PROMHUB_X_CLIENT_SECRET` | X OAuth 2.0 Client Secret | X 연결 시 필수 |
| `PROMHUB_META_GRAPH_VERSION` | Instagram·Facebook Graph API 버전 | `v23.0` |
| `PROMHUB_DATA_DIR` | 게시물과 생성 이미지 저장 디렉터리 | 프로젝트의 `data/` |
| `PROMHUB_WEB_DIR` | Node.js 서버가 제공할 웹 빌드 디렉터리 | 프로젝트의 `dist/` |
| `PROMHUB_API_TARGET` | Vite 개발 프록시 대상 | `http://localhost:3000` |
| `PROMHUB_TOURISM_API_TARGET` | 관광 데이터 요청만 보낼 API 주소 | 미설정 시 `PROMHUB_API_TARGET`과 동일 |

PowerShell에서 현재 터미널 세션에 키를 설정하는 예시:

```powershell
$env:GEMINI_API_KEY = "..."
$env:POLLINATIONS_API_KEY = "sk_..."
$env:SHOTSTACK_API_KEY = "..."
$env:SHOTSTACK_ENVIRONMENT = "stage"
$env:TOURISM_PHOTO_API_KEY = "관광사진_API_일반_인증키"
$env:TOURISM_AUDIO_API_KEY = "오디오_가이드_API_일반_인증키"
$env:TOURISM_INFO_API_KEY = "국문_관광정보_API_일반_인증키"
$env:PROMHUB_NAVER_MAP_NCP_KEY_ID = "네이버_지도_ncpKeyId"
$env:PROMHUB_PUBLIC_API_ORIGIN = "http://127.0.0.1:3000"
$env:PROMHUB_OAUTH_FRONTEND_ORIGIN = "http://localhost:5173"
$env:PROMHUB_SOCIAL_TOKEN_SECRET = "충분히-긴-무작위-비밀값"
```

공개 서버가 OAuth 콜백을 받고 로컬 Vite 화면으로 돌아오게 하려면 다음처럼 분리합니다.
Meta 등 SNS 개발자 콘솔에는 로컬 주소가 아니라 `PROMHUB_PUBLIC_API_ORIGIN`으로 만든 공개 HTTPS 콜백 URL을 등록합니다.

```powershell
$env:PROMHUB_ALLOWED_ORIGIN = "http://localhost:5173"
$env:PROMHUB_PUBLIC_API_ORIGIN = "https://api.example.com"
$env:PROMHUB_OAUTH_FRONTEND_ORIGIN = "http://localhost:5173"
$env:PROMHUB_API_TARGET = "https://api.example.com"
```

`localhost`와 `127.0.0.1`은 서로 다른 Origin이므로 브라우저에서 실제로 여는 주소와 정확히 맞춰야 합니다.
Origin 환경변수는 `http://localhost:5173`처럼 프로토콜까지 포함해 입력합니다. 로컬 주소에서 프로토콜을 빠뜨린 경우 서버가 `http://`를 보정하지만, 배포 설정에는 완전한 URL을 저장하는 것이 안전합니다.

각 SNS 개발자 콘솔에는 아래 콜백 URL을 정확히 등록합니다. `PROMHUB_PUBLIC_API_ORIGIN`은 SNS가 접근할 수 있는 실제 HTTPS 주소여야 하며, `PROMHUB_OAUTH_FRONTEND_ORIGIN`은 인증 후 돌아갈 로컬 또는 배포 프런트엔드 주소입니다.

```text
{PROMHUB_PUBLIC_API_ORIGIN}/api/leaderboard/connections/instagram/callback
{PROMHUB_PUBLIC_API_ORIGIN}/api/leaderboard/connections/youtube/callback
{PROMHUB_PUBLIC_API_ORIGIN}/api/leaderboard/connections/facebook/callback
{PROMHUB_PUBLIC_API_ORIGIN}/api/leaderboard/connections/x/callback
```

환경 변수는 서버가 시작될 때 읽습니다. 값을 추가하거나 변경했다면 실행 중인 서버를 종료한 후 같은 터미널에서 다시 시작해야 합니다. PowerShell의 `$env:`로 설정한 값은 해당 터미널을 닫으면 사라집니다.
네이버 클라우드 콘솔의 Maps 애플리케이션에는 실제 웹 Origin(로컬 개발 주소와 배포 HTTPS 주소)을 Web 서비스 URL로 등록해야 합니다.

연결 준비 상태 확인:

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/content-studio/config
```

각 제공자의 `ready` 값이 `True`인지 확인합니다. 이 응답에는 실제 API 키가 포함되지 않습니다.

### 사용자가 자신의 API 키로 생성하기

콘텐츠 스튜디오의 "AI 엔진" 선택 바로 아래 "내 API 키" 입력란에 개인 API 키(Gemini/OpenAI/Anthropic 중 선택한 엔진에 맞는 키)를 붙여넣으면, 서버에 설정된 공용 키 대신 그 키로 문구가 생성됩니다. 입력한 키는 이 브라우저의 `localStorage`에만 저장되고 서버 파일에는 기록되지 않습니다. 비워두면 서버의 `GEMINI_API_KEY`/`OPENAI_API_KEY`/`ANTHROPIC_API_KEY`를 그대로 사용합니다.

관광 데이터 API의 개별 연결 준비 상태도 확인할 수 있습니다.

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/tourism-data/config
```

### 서버와 웹 실행

```bash
pnpm install
pnpm run server
```

로컬 실행에서는 `PROMHUB_SESSION_SECRET`이 없으면 `data/.local-session-secret`을 한 번 생성해
재사용합니다. 따라서 서버를 다시 시작해도 로그인 세션이 유지됩니다. 운영 서버의 `pnpm start`는
환경변수로 전달한 세션 키를 계속 사용합니다.

별도 터미널에서 웹 개발 서버를 실행합니다.

```bash
pnpm run dev
```

브라우저에서 Vite가 표시한 주소(기본값 `http://localhost:5173`)를 엽니다. 개발 서버는 `/api` 요청을 `http://localhost:3000`의 API 서버로 전달합니다.

### 로컬 프런트엔드에서 Azure API 개발 서버 사용

프런트엔드는 로컬 Vite 개발 서버에서 실행하고 API만 Azure App Service에서 실행할 수 있습니다. 이 구성에서는 TypeScript 서버를 로컬에서 JavaScript로 컴파일한 뒤 API 실행에 필요한 결과물만 Azure에 올립니다.

먼저 서버를 컴파일합니다.

```powershell
pnpm run server:build
```

Azure App Service의 `/home/site/wwwroot/`에는 다음 항목만 업로드합니다.

```text
package.json
server-dist/
```

API 전용 서버에는 프런트엔드 빌드 결과인 `dist/`가 필요하지 않습니다. `src/`, `server/`, `mobile/`, `node_modules/`, TypeScript 설정 파일도 업로드하지 않습니다. Azure에서 서버 코드를 직접 수정하거나 다시 빌드하려는 경우에는 이 배포 방식 대신 원본 저장소 전체를 사용해야 합니다.

Azure App Service의 Node.js 런타임은 Node.js 20 이상으로 설정하고 Startup Command에는 다음을 입력합니다.

```text
npm start
```

Azure App Service의 환경 변수에는 AI 제공자 API 키와 함께 영구 데이터 경로를 등록합니다. `PORT`는 Azure가 자동으로 제공하므로 직접 설정하지 않습니다.

```text
PROMHUB_DATA_DIR=/home/promhub-data
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.6-flash
POLLINATIONS_API_KEY=...
POLLINATIONS_IMAGE_MODEL=flux
SHOTSTACK_API_KEY=...
SHOTSTACK_ENVIRONMENT=stage
TOURISM_PHOTO_API_KEY=...
TOURISM_AUDIO_API_KEY=...
TOURISM_INFO_API_KEY=...
PROMHUB_NAVER_MAP_NCP_KEY_ID=...
```

배포 후 다음 주소에서 API 상태를 확인합니다.

```text
https://<앱이름>.azurewebsites.net/api/health
```

정상 상태에서는 다음 응답이 반환됩니다.

```json
{"status":"ok"}
```

`dist/`를 올리지 않은 API 전용 구성에서는 앱의 루트 주소(`/`)가 `404`를 반환해도 정상이며, `/api/health`와 필요한 `/api/*` 경로로 동작을 확인합니다.

로컬 PowerShell에서 Vite 프록시 대상을 Azure API 주소로 설정하고 프런트엔드를 실행합니다.

```powershell
$env:PROMHUB_API_TARGET = "https://<앱이름>.azurewebsites.net"
pnpm run dev
```

브라우저는 계속 `http://localhost:5173`으로 접속합니다. 브라우저의 `/api` 요청은 로컬 Vite 프록시를 거쳐 Azure API로 전달되므로 프런트엔드의 API 경로를 변경할 필요가 없습니다.

배포된 API가 아직 최신 서버 코드를 반영하지 않았다면 관광 데이터만 그쪽에서 읽고 나머지는 로컬 서버로 보낼 수 있습니다. 관광공사 인증키 없이 로컬에서 사진을 확인할 때 쓰는 개발용 구성입니다.

```powershell
$env:PROMHUB_TOURISM_API_TARGET = "https://<앱이름>.azurewebsites.net"
pnpm run server
pnpm run dev
```

이 구성에서 개인 API 키가 실리는 `/api/content-studio` 요청은 로컬 서버로만 갑니다.

Azure API는 인터넷에서 접근할 수 있으므로 개발용 App Service에는 Access Restrictions를 설정해 개발자의 공인 IP만 허용하는 것을 권장합니다. CORS는 접근 인증을 대신하지 않습니다.

### 모바일 브라우저에서 실행

컴퓨터와 휴대폰을 같은 Wi-Fi에 연결합니다. 먼저 API 서버를 실행합니다.

```powershell
pnpm run server
```

별도 PowerShell에서 모바일 접속용 Vite 서버를 실행합니다.

```powershell
pnpm run dev:mobile
```

컴퓨터의 Wi-Fi IPv4 주소를 확인합니다.

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notlike "127.*" -and $_.PrefixOrigin -ne "WellKnown" } |
  Select-Object InterfaceAlias, IPAddress
```

예를 들어 컴퓨터 주소가 `192.168.0.15`라면 휴대폰 브라우저에서 다음 주소를 엽니다.

```text
http://192.168.0.15:5173
```

Windows 방화벽 안내가 표시되면 신뢰하는 개인 네트워크에서만 Node.js의 접근을 허용합니다. 휴대폰의 로컬 HTTP 접속에서는 웹 기능을 사용할 수 있지만 서비스 워커와 홈 화면 설치는 브라우저 보안 정책상 제한될 수 있습니다. HTTPS로 배포하면 전체 PWA 기능이 활성화됩니다.

### Android·iPhone 앱에서 실행

휴대폰에 Expo Go를 설치하고 컴퓨터와 같은 Wi-Fi에 연결합니다. API 서버와 모바일 웹 서버를 각각 실행합니다.

```powershell
# 첫 번째 터미널
pnpm run server

# 두 번째 터미널
pnpm run dev:mobile
```

세 번째 터미널에서 Expo를 실행합니다. 앱은 Expo Go가 연결한 컴퓨터의 LAN 주소를 읽어 `http://<컴퓨터-IP>:5173`을 웹 주소로 자동 사용합니다. 이전에 설정한 `EXPO_PUBLIC_PROMHUB_URL`이 남아 있어도 Expo 개발 중에는 LAN 주소가 우선됩니다.

```powershell
pnpm run app
```

터미널에 표시되는 QR 코드를 Android 또는 iPhone의 Expo Go로 스캔합니다. 앱의 로딩 화면에 `http://192.168.0.15:5173`처럼 자동 계산된 웹 주소가 표시됩니다.

`EXPO_PUBLIC_PROMHUB_URL`은 Expo LAN 주소를 얻을 수 없는 배포 빌드나 특수 네트워크 환경에서만 대체 주소로 사용됩니다.

```powershell
$env:EXPO_PUBLIC_PROMHUB_URL = "https://promhub.example.com"
pnpm run app
```

Expo Go에서 `PromHub를 불러오는 중입니다` 화면이 계속 표시되면 다음 항목을 확인합니다.

- 앱 로딩 화면의 주소가 `ipconfig`의 Wi-Fi 또는 이더넷 IPv4 주소와 같은지 확인합니다.
- 환경변수를 변경한 뒤 실행 중인 Expo를 종료하고 `pnpm run app -- --clear`로 다시 실행합니다.
- 휴대폰 브라우저에서 같은 주소(예: `http://192.168.0.15:5173`)가 열리는지 확인합니다.
- 앱은 15초 안에 웹 서버가 응답하지 않으면 접속을 시도한 주소와 함께 오류를 표시합니다.

Android 에뮬레이터가 설정되어 있다면 다음 명령으로 바로 실행할 수 있습니다.

```powershell
pnpm run app:android
```

`pnpm run app:ios`는 macOS와 Xcode의 iOS 시뮬레이터가 필요합니다. Windows에서도 실제 iPhone의 Expo Go를 이용한 확인은 가능합니다. 배포용 독립 앱에서는 `EXPO_PUBLIC_PROMHUB_URL`에 공개 HTTPS 주소를 설정해야 합니다. 이 값은 앱에 포함되는 공개 주소이므로 API 키나 비밀값을 넣으면 안 됩니다.

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `pnpm run dev` | Vite 개발 서버 실행 |
| `pnpm run dev:mobile` | 같은 Wi-Fi의 휴대폰에서 접속 가능한 Vite 서버 실행 |
| `pnpm run build` | 웹 TypeScript 검사, 웹 프로덕션 빌드 및 API 서버 컴파일 |
| `pnpm run server:build` | API 서버만 컴파일 |
| `pnpm start` | 컴파일된 Node.js 서버 실행 (`dist/`가 있으면 웹도 함께 제공) |
| `pnpm run server` | API 서버 컴파일 및 실행 |
| `pnpm run posts` | 저장된 게시물 목록 출력 |
| `pnpm run posts -- add "제목" "내용" "작성자"` | 터미널에서 게시물 등록 |
| `pnpm run preview` | 빌드 결과 미리보기 |
| `pnpm run preview:mobile` | 프로덕션 빌드를 휴대폰 접속이 가능한 주소로 미리보기 |
| `pnpm run app` | Expo LAN 모드로 실행하고 앱에서 컴퓨터 IP를 자동 적용해 Android·iPhone에서 열기 |
| `pnpm run app:android` | Android 에뮬레이터 또는 연결 기기에서 앱 열기 |
| `pnpm run app:ios` | macOS iOS 시뮬레이터에서 앱 열기 |
| `pnpm run app:typecheck` | 네이티브 앱 TypeScript 검사 |

## 프로젝트 구조

```text
src/features/post-feed/  웹 게시물 목록 기능과 API 클라이언트
src/features/content-studio/ AI 콘텐츠 생성 화면과 API 클라이언트
src/features/gallery/      관광사진·오디오 가이드 화면과 API 클라이언트
src/features/mobile-app/ 모바일 설치, 네트워크 상태 및 서비스 워커
mobile/src/              Expo React Native 네이티브 앱 화면
mobile/app.config.ts     Android·iOS 앱 식별자와 Expo 설정
server/features/content-studio/ AI 제공자 연동, 미디어 저장 및 API 라우트
server/features/tourism-data/ 한국관광공사 관광사진·오디오 API 연동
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

게시물의 AI 생성, 등록, 조회와 이미지·숏폼 제작, 한국관광공사 관광사진·오디오 가이드 조회, 모바일 PWA 및 Expo 기반 Android·iOS 앱 실행을 지원합니다. 게시물 수정·삭제, 사용자 인증, 원격 데이터베이스, 성과 대시보드, 영구 외부 미디어 보관, 앱스토어 제출용 서명 APK·AAB·IPA 빌드는 아직 구현되어 있지 않습니다. 외부 API 호출에는 각 제공자의 잔액과 사용량 제한이 적용됩니다.
