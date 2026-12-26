# 천국고시 데이터베이스

버전이 붙은 SQL 파일은 `supabase/migrations/`에 있다. 새 프로젝트에 적용하는 최초 스키마다. 이미 서비스 중인 DB는 백업을 복원한 별도 개발 프로젝트에서 이름 충돌과 기존 회원 이전 방법을 먼저 검토한다. 이 마이그레이션은 과거 브라우저 저장소나 기존 Auth 회원을 자동 이전하거나 초기화하지 않는다.

## 소유권과 권한

`auth.users.id`에서 `profiles.id`로, 다시 각 회원별 행의 `user_id`로 이어진다. 계정 삭제 시 외래 키가 회원 기록과 서버 세션을 연쇄 삭제한다. 게시 공지와 감사 기록은 계정과 별도로 유지한다.

| 관계 | 내용 |
| --- | --- |
| profiles | UUID, 고유한 소문자 login_key, 표시용 아이디, 닉네임, 내부 인증 주소, 정지 및 변경 의무, 활동일, 기록 버전, 세션 세대 |
| user_roles | 회원당 user 또는 super_admin 한 행 |
| gateway_sessions | 토큰 해시, 사용자와 세션 세대 복합 외래 키, 절대 만료 시각 |
| rate_limits | 요청 제한용 해시, 누적 횟수, 만료 시각 |
| learning_plans, milestones | 과정과 학습 범위, 요일과 휴식일, 시험일, 사용자가 지정한 분기 목표일 |
| verse_progress | 장과 절을 키로 삼은 레벨, 간격, 다음 복습 시각, 연속 성공 기록 |
| memorization_attempts | 시도 UUID, 모드, 정확도, 소요 시간, 성공·힌트·복습 여부, 시각 |
| error_records, verse_notes | 개인별 오류 유형과 위치, 차이 문자, 횟수 및 개인 메모 |
| study_sessions | 시도 시각을 한국 날짜로 변환해 합산한 일별 학습 초 |
| user_settings | 글자 크기와 다크 모드 |
| verse_similarity | 절 쌍과 유사도용 테이블. 초기 데이터는 비어 있다. |
| announcements | 시작·종료 시각, 공개·중요·고정, 제목과 본문 |
| admin_audit_logs | UUID, 실행자와 대상 UUID, 시각, 작업, 결과, 사유. 미인증 시 실행자는 비어 있다. |

모든 공개 테이블에 RLS를 켜고 anon, authenticated, PUBLIC의 직접 권한을 회수한다. 허용 정책이 없어 직접 접근은 기본 거부된다. 회원 데이터는 Edge Function이 세션으로 소유자를 결정한 뒤 서버 권한으로 조회한다. `member_metrics`는 호출자 권한으로 실행되는 뷰다. `overview`와 `member_detail`은 관리자 통계에 필요한 집계만 반환한다. RPC 실행 권한은 service_role에만 있다. 별도 스키마의 트리거는 Auth에서 오는 계정 생성과 비밀번호 변경, 정지에만 사용한다.

## 저장과 충돌

각 기록 테이블은 회원마다 JSONB 문서 한 행을 가진다. `load_state`는 한 시점의 버전과 상태를 조합한다. 미저장 회원은 버전 0과 빈 상태(null)를 받는다. `save_state`는 기존 버전이 일치할 때만 증가시킨 뒤 같은 트랜잭션에서 모든 문서를 변경한다. 결과가 null이면 API가 HTTP 409로 응답한다. 초기화도 버전을 올려 과거 사본의 덮어쓰기를 방지한다. 시도 이력이 늘면 전송량과 쓰기 비용이 증가한다. 현재 게이트웨이의 요청 본문 제한은 자바스크립트 문자열 길이 1,200만이다.

## 확인

`pnpm exec vitest run tests/integration/db.test.ts`가 임시 PGlite에 Auth 테이블과 역할을 모사하고 실제 마이그레이션을 적용한다. 전체 Auth, PostgREST, Edge 연결 확인은 [관리자 안내](ADMIN_GUIDE.md)의 로컬 통합 절차를 사용한다. 운영 DB에 시험 계정을 만들지 않는다.
