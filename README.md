# CAMPUS AI v1.0

화이트 + 에메랄드 그린 테마의 Node.js 기반 AI 채팅 웹앱입니다.

## 필요한 환경
- Node.js 20 이상
- OpenAI 또는 OpenAI 호환 API 키

## 실행 방법

1. 이 폴더에서 터미널/CMD를 엽니다.
2. 의존성을 설치합니다.

   ```bash
   npm install
   ```

3. `.env.example` 파일을 복사해 `.env`로 이름을 바꿉니다.
4. `.env` 파일에서 `AI_API_KEY`를 실제 API 키로 바꿉니다.
5. 필요하면 `AI_BASE_URL`, `AI_MODEL`을 사용하는 API 제공업체에 맞게 수정합니다.
6. 서버를 실행합니다.

   ```bash
   npm start
   ```

7. 브라우저에서 http://127.0.0.1:3000 을 엽니다.

## 환경 변수

| 변수 | 설명 | 기본값 |
|---|---|---|
| `PORT` | 서버 포트 | `3000` |
| `HOST` | 바인딩 주소 | `127.0.0.1` |
| `AI_BASE_URL` | OpenAI 호환 API의 기본 URL (`/v1` 포함) | `https://api.openai.com/v1` |
| `AI_API_KEY` | API 인증 키 | 없음 |
| `AI_MODEL` | 기본 모델 ID | `gpt-4o-mini` |
| `AI_SYSTEM_PROMPT` | AI의 기본 지침 | CAMPUS AI 기본 지침 |

## 파일 구조

```text
campus-ai/
├─ public/
│  ├─ index.html
│  ├─ style.css
│  └─ app.js
├─ .env.example
├─ .gitignore
├─ package.json
├─ server.js
└─ README.md
```

## 보안 및 참고
- API 키는 `.env`에만 저장하며 프론트엔드로 전송하지 않습니다.
- `.env`는 `.gitignore`에 포함되어 있습니다. API 키를 GitHub 등에 올리지 마세요.
- 이 버전의 대화 기록은 현재 브라우저의 `localStorage`에 저장됩니다.
- 코딩/이미지 메뉴는 UI 자리만 준비되어 있으며, 실제 기능은 후속 버전에서 연결해야 합니다.
- APK 및 EXE 패키징은 웹앱 기능을 안정화한 다음 단계에서 진행합니다.
- API 제공업체마다 모델 이름, 스트리밍 지원 및 호환성이 다를 수 있습니다.
