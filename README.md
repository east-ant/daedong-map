# 대동여지도 (our-map)

사용자 피드백으로 함께 만드는 생활 편의 시설 지도. Next.js App Router + Supabase + 카카오맵.

- 기획·아키텍처: [docs/우리의 지도 - 서비스 기획서 & 기술 아키텍처.md](docs/우리의%20지도%20-%20서비스%20기획서%20&%20기술%20아키텍처.md)
- QA 백로그: [docs/QA.md](docs/QA.md)
- 작업 규칙: [AGENTS.md](AGENTS.md)

## 로컬 실행

필요: Node.js 20.9 이상

```bash
npm install
cp .env.example .env   # 값 채우기 (이미 .env가 있으면 생략)
npm run dev
```

브라우저에서 http://localhost:3000 을 연다.

### 외부 서비스 설정 (로컬 주소 등록)

- **카카오맵**: Kakao Developers → 내 애플리케이션 → 플랫폼 → Web에 `http://localhost:3000` 등록. 안 하면 지도가 뜨지 않는다.
- **Google 로그인 (Supabase Auth)**: Supabase 대시보드 → Authentication → URL Configuration → Redirect URLs에 `http://localhost:3000/auth/callback` 추가.

## 명령어

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 (http://localhost:3000) |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint |
| `npm test` | Vitest 단위 테스트 |
| `npm run db:migrate` | `supabase/migrations` 적용 (`SUPABASE_DB_URL` 필요) |
| `npm run db:expire-pending` | 기한 지난 pending 마커 만료 처리 |
| `npm run db:test-feedback` | 실제 DB 대상 피드백 상태 전이 테스트 |
