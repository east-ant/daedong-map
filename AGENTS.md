# 대동여지도 프로젝트 작업 규칙

## 기준 문서

- 제품 요구사항과 기술 결정의 기준은 `docs/우리의 지도 - 서비스 기획서 & 기술 아키텍처.md`입니다.
- 구현 중 기준 문서와 코드가 충돌하면 임의로 결정하지 않고 사용자에게 확인합니다.
- 원본 기획서의 MVP 범위, 상태 전이 규칙, 개인정보 원칙을 우선 보존합니다.

## 진행 방식

- 작업은 기획서 11장의 Codex 구현 순서를 따릅니다.
- 각 단계는 완료 기준을 검증한 뒤 중단하고 사용자에게 보고합니다.
- 사용자의 확인 전에는 다음 단계로 넘어가지 않습니다.
- 외부 API, OAuth, 지도 SDK, Supabase, 배포 설정 또는 키가 필요한 시점에는 즉시 사용자에게 질문합니다.
- 비밀값은 채팅이나 소스 코드에 기록하지 않고 환경 변수로 관리합니다.
- 현재 MVP 소셜 로그인은 Google만 지원하고 Kakao 로그인은 후순위로 둡니다.

## 핵심 제품 규칙

- 게스트는 지도 열람과 방문 피드백을 할 수 있지만 마커 등록은 할 수 없습니다.
- 회원만 마커를 등록하고 본인 미확정 마커를 삭제할 수 있습니다.
- 신규 마커는 `pending` 상태와 회색 마커로 시작합니다.
- `MIN_FEEDBACK=10`, `CONFIRM_RATIO=70%`, `REMOVE_RATIO=40%`, `RECENT_WINDOW=10`, `VISIT_RADIUS=50m`, `REVOTE_DAYS=30`, `PENDING_TTL=90일`은 설정값으로 관리합니다.
- 확정 전 판정은 유효 피드백 10건 이상에서 있었다 비율 70% 이상이면 확정, 미만이면 삭제입니다.
- 확정 후 판정은 최근 유효 피드백 10건 중 있었다 비율이 40% 미만이면 삭제입니다.
- 사용자의 이동 경로는 저장하지 않습니다. 피드백 제출 시점의 위치는 거리 검증에만 사용하고 원본 좌표를 저장하지 않습니다.
- 이동 속도 기반 어뷰징 검증은 원본 위치를 저장하지 않는 개인정보 원칙과 충돌하므로 MVP에서 제외합니다. 현재 거리, GPS 정확도, 재투표 간격, IP 해시 기반 제한을 사용합니다.
- Sentry 오류 모니터링은 MVP에서 제외합니다. `SENTRY_DSN`은 추후 모니터링 도입 시 연결할 예정이며 현재 기능에는 사용하지 않습니다.

## 기술 방향

- Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL/PostGIS, Supabase Auth/Storage, Vercel을 기본 방향으로 사용합니다.
- 클라이언트는 데이터베이스에 직접 접근하지 않고 Next.js API를 통해서만 읽기와 쓰기를 수행합니다.
- 지도 SDK는 교체 가능한 어댑터 뒤에 둡니다.
- 상태 전이와 집계는 동시 요청에도 안전하도록 데이터베이스 트랜잭션으로 처리합니다.
- 임계값은 코드에 하드코딩하지 않고 `app_settings`에서 읽습니다.

## UI 디자인 규칙

- 모든 신규·수정 UI는 글래스모피즘 스타일을 기본으로 사용합니다.
- 오버레이, 캡슐, 카드, 모달은 공통 `.glass` 토큰을 우선 사용합니다.
- 글래스 스타일은 반투명 배경, backdrop blur, 밝은 테두리, 얕은 내부 하이라이트와 그림자를 포함해야 합니다.
- 글래스 안에 또 다른 글래스 면을 중첩하지 않고, 내부 강조 영역은 불투명 또는 반투명 흰색 면으로 구분합니다.
- 기능 로직과 API를 수정하지 않는 UI 작업에서는 기존 핸들러와 상태를 재사용합니다.

## 품질 규칙

- 상태 전이의 경계값을 테스트합니다: 9/10건, 69%/70%, 확정 후 39%/40%.
- 실제 외부 서비스 없이도 테스트할 수 있도록 지도 제공자와 위치 정보를 대체할 수 있게 설계합니다.
- 변경한 단계의 완료 기준을 실행 가능한 테스트 또는 검증 절차로 확인합니다.
- 사용자가 승인하기 전에는 다음 구현 단계로 진행하지 않습니다.

## QA 추적 규칙

- QA 백로그와 상태의 기준 문서는 `docs/QA.md`입니다.
- QA 작업을 시작할 때 해당 항목을 `in_progress`로 변경합니다.
- 코드 수정 후 린트, 테스트, 빌드와 관련 기능 검증을 수행합니다.
- 검증을 통과하면 `done`, 수정은 끝났지만 사용자 확인이 필요하면 `ready_for_qa`, 외부 설정이나 결정이 필요하면 `blocked`로 기록합니다.
- 각 완료 항목에는 처리 파일, 검증일, 검증 결과와 주요 비고를 `docs/QA.md`에 남깁니다.
- QA 항목을 임의로 완료 처리하지 않고, 사용자 확인 또는 실행 가능한 검증 결과가 있을 때만 완료 처리합니다.
- 새로운 버그나 회귀가 발견되면 우선순위, 상태, 재현 조건, 완료 기준을 QA 문서에 추가합니다.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
