#!/usr/bin/env bash
set -euo pipefail
# Disposable runners only. Never use remote credentials.
test "${GITHUB_ACTIONS:-}" = true
supabase start -x studio,logflare,vector,imgproxy,inbucket,pgadmin,postgres-meta,supavisor,realtime,storage-api > /dev/null
trap 'supabase stop --no-backup >/dev/null' EXIT
eval "$(supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
export SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" SERVICE_ROLE_KEY
[[ "$SUPABASE_URL" == "http://127.0.0.1:54321" ]]
export ADMIN_USERNAME=sdm_04A
ADMIN_INITIAL_PASSWORD="$(openssl rand -hex 24)"
export ADMIN_INITIAL_PASSWORD
supabase functions serve gateway > /dev/null 2>&1 &
for i in {1..90}; do
  if curl -fsS -X OPTIONS "$SUPABASE_URL/functions/v1/gateway" -H "apikey: $ANON_KEY" >/dev/null 2>&1; then break; fi
  sleep 2
done
pnpm exec tsx scripts/bootstrap-admin.ts
ADMIN_INITIAL_PASSWORD="$(openssl rand -hex 24)" pnpm exec tsx scripts/bootstrap-admin.ts
pnpm exec tsx tests/integration/live.ts
