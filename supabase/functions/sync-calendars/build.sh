#!/bin/sh
# Builds index.ts (one file, so it can be pasted into the Supabase editor).
cd "$(dirname "$0")"
{
  echo "// Supabase Edge Function: imports each person's Google Calendar (secret iCal link)."
  echo "// Called every 15 minutes by the database (pg_cron) and by the app's \"Sync now\" button."
  echo "// Deploy with \"Verify JWT\" OFF. Uses secrets WEBHOOK_SECRET (+ built-in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)."
  echo "// GENERATED from ics.js + server.part.js by build.sh — edit those, then rebuild."
  echo ""
  echo "import { createClient } from 'npm:@supabase/supabase-js@2';"
  echo ""
  sed 's/^export function parseICS/function parseICS/' ics.js
  cat server.part.js
} > index.ts
