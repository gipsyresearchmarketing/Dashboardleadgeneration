#!/bin/bash
# Bundle api/ (handler Vercel) jadi 1 Supabase Edge Function: supabase/functions/api/index.js
# Pakai: ./scripts/build-edge.sh   lalu   npx supabase functions deploy api --project-ref ugxrtiitmqrfrdpmcxka
set -e
cd "$(dirname "$0")/.."
[ -d node_modules/nodemailer ] || npm install --no-audit --no-fund --silent
npx --yes esbuild@0.24.0 edge/entry.js \
  --bundle --platform=node --format=esm --target=es2022 \
  --outfile=supabase/functions/api/index.js \
  --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url); globalThis.global = globalThis.global || globalThis; import { setImmediate as __si, clearImmediate as __ci } from 'node:timers'; globalThis.setImmediate = globalThis.setImmediate || __si; globalThis.clearImmediate = globalThis.clearImmediate || __ci;" \
  --define:process.env=__ENV \
  --log-level=warning
echo "✅ bundle: supabase/functions/api/index.js ($(du -h supabase/functions/api/index.js | cut -f1))"
