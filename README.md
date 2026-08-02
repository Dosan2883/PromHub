# PromHub

서버에 저장된 게시물을 조회하는 웹 화면입니다.

## 실행

```bash
npm install
pnpm run server
pnpm run dev
```

첫 번째 명령은 게시물을 로컬 `data/posts.json`에 저장하는 API 서버를 실행합니다. 두 번째 명령은 웹 화면을 실행합니다. 개발 서버는 `/api` 요청을 `http://localhost:3000`으로 전달합니다.

### 게시물 저장 API

`POST /api/posts`에 아래 형식으로 전송하면 게시물이 저장됩니다.

```json
{
  "title": "제목",
  "content": "내용",
  "author": "작성자"
}
```

저장된 게시물은 `GET /api/posts?page=1&limit=10`으로 조회되며, 웹 화면에도 바로 표시됩니다.

## 터미널에서 확인

웹을 열지 않아도 아래 명령으로 저장된 게시물 목록을 볼 수 있습니다.

```bash
pnpm run posts
```

터미널에서 게시물을 직접 저장하려면 다음 형식을 사용합니다.

```bash
pnpm run posts -- add "제목" "내용" "작성자"
```
