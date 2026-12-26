# 개발과 운영 배포

## 개발
Node.js 24와 pnpm 11.25.0을 사용한다. pnpm install --frozen-lockfile 이후 pnpm dev로 시작한다. 별도 승인이 없으면 본문을 잠근다. 테스트할 때도 검증한 SHA-256을 별도 프로세스 변수로 제공한다. .env 파일에 있는 값을 빌드 게이트가 자동으로 읽지 않는다.

~~~powershell
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
pnpm check
pnpm lint
pnpm test
pnpm exec deno check supabase/functions/gateway/index.ts
pnpm exec deno test --config supabase/functions/gateway/deno.json supabase/functions/gateway/validation_test.ts
pnpm exec playwright test app.spec.ts
pnpm build:dev
node scripts/scan.ts
~~~

검토가 끝난 자료를 시험하려면 아래처럼 별도로 승인값을 입력한다. CI 또는 앱이 저장소의 manifest에서 승인값을 자동 채우면 안 된다.

~~~powershell
$env:APPROVED_SCRIPTURE_SHA256 = Read-Host '검토한 파일 SHA-256'
node scripts/verify-scripture.ts
pnpm exec playwright test verified.spec.ts
pnpm dev
~~~

## Supabase
1. 전용 개발 프로젝트에서 먼저 시험한다. 기존 다른 서비스의 DB에 적용하지 않는다. [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)를 설치하고 로그인한다.
2. 프로젝트 루트에서 아래 명령을 실행한다. dry-run 결과가 저장소의 의도한 마이그레이션과 일치할 때만 적용한다.

~~~sh
supabase login
supabase link --project-ref PROJECT_REF
supabase db push --dry-run
supabase db push
supabase functions deploy gateway
~~~

3. Dashboard의 Auth 설정에서 신규 가입과 익명 로그인을 끄고 이메일·비밀번호 로그인 제공자는 활성화한다. 실제 이메일 발송은 사용하지 않는다. 비밀번호 최소 길이 6을 설정한다. Edge Function은 기본 서버 전용 서비스 키를 사용한다. 브라우저에는 프로젝트 URL과 publishable 키만 제공한다. 로컬은 .env.local에 VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY만 넣는다.
4. [관리자 안내](ADMIN_GUIDE.md)에 따라 서버 환경에서 한 번만 초기화한다. GitHub Actions의 일회용 로컬 계정과 운영 계정은 별개다. 운영자는 첫 비밀번호 변경, 관리자 인증 앱, 정지·복귀, 두 기기 저장과 로그아웃, 공지 기간을 확인한다. 백업 및 복구와 보존 기간을 확인한 뒤 운영 전용 프로젝트에서 같은 절차를 반복한다.

## GitHub Pages
1. [본문 검증 절차](SCRIPTURE_VERIFICATION.md)로 정식 파일을 독립적으로 검토한다. GitHub Settings → Secrets and variables → Actions → Variables에서 APPROVED_SCRIPTURE_SHA256, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY를 설정한다. 관리자 암호나 서버 키를 GitHub에 넣지 않는다.
2. main 규칙에 PR 필수, CODEOWNERS 검토, 최신 변경 재검토, check 및 integration 성공을 요구한다. 조직 정책에 맞춰 별도 검토자를 지정한다. github-pages 환경의 허용 브랜치를 main으로 제한하고 배포 승인을 적용한다.
3. 기존 브랜치 직접 배포가 켜져 있다면 병합 전에 Settings → Pages → Source를 GitHub Actions로 바꾼다. 원본 저장소 루트를 직접 공개하지 않는다.
4. 두 검사가 통과한 변경만 병합한다. Actions에서 Publish approved release를 main에 수동 실행한다. 새 원본 44개 재수집, 파일 바이트 비교, 해시, 빌드, 비밀값 검사 후 dist만 배포한다. 공식 사이트 접근 오류도 배포를 막는다. [Pages 공식 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
5. 배포 주소에서 새로고침, /admin 직접 접근, 회원가입·로그인, 오프라인 재접속을 점검한다. 문제 발생 시 배포를 중지하고 이전 검증 커밋을 PR로 복구한다. DB를 초기화하지 않는다. 변경된 원문은 반드시 다시 검토한다.

운영 브랜치 보호와 환경 승인, 서버 설정, 운영용 비밀값은 이 코드의 외부 설정이다. 운영 승인 없이 개발용 dist를 게시하지 않는다.
