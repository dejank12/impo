

## Plan: Option 1 — Render free + UptimeRobot keep-alive

### What you'll do (once, ~10 min)

1. Create a GitHub repo from the bundle I generate.
2. Connect it to Render → free Docker service auto-deploys.
3. Add an UptimeRobot monitor pointing at `/health` every 5 min → no cold starts.
4. Send me the Render URL.
5. I prompt for two secrets (`INK_SERVICE_URL`, `INK_SERVICE_TOKEN`) via Lovable Cloud.

### What I'll build

**A. Microservice bundle** → `/mnt/documents/gs-inkcov-service.zip`

Four files:

- `main.py` — FastAPI with two routes:
  - `GET /health` → `{ ok: true }` (for UptimeRobot pings, no auth)
  - `POST /ink-coverage` → requires `Authorization: Bearer <INK_SERVICE_TOKEN>`. Accepts a PDF, runs `gs -dBATCH -dNOPAUSE -dQUIET -sDEVICE=inkcov -sOutputFile=- <pdf>`, parses per-page output with regex `Page\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)`, returns `{ pages: [{ page, C, M, Y, K, TAC }] }` as percentages.
- `requirements.txt` — `fastapi`, `uvicorn[standard]`, `python-multipart`.
- `Dockerfile` — `python:3.11-slim` + `apt-get install ghostscript` + uvicorn on `$PORT`.
- `README.md` — step-by-step Render deploy + UptimeRobot setup + how to generate a strong bearer token.

**B. Lovable Cloud edge function** → `supabase/functions/ink-coverage-proxy/index.ts`

- Reads `INK_SERVICE_URL` + `INK_SERVICE_TOKEN` from secrets.
- Accepts `multipart/form-data` with `file` field; validates ≤50 MB, content-type pdf.
- Forwards to microservice with bearer auth, returns JSON straight through.
- CORS headers + OPTIONS preflight.

**C. Frontend** → `src/lib/remoteInkService.ts` (new) + `src/lib/inkAnalysis.ts` (modified)

- New `analyzePdfKCoverageRemote(file)` calls `supabase.functions.invoke('ink-coverage-proxy')`.
- `inkAnalysis.ts` branches on a feature flag `VITE_USE_REMOTE_INKCOV`:
  - `true` → remote service, source `mupdf-cmyk+native-press-k`
  - falsy / failure → existing WASM fallback (no outage if microservice down)
- Update `ColorDetectionSource` in `src/lib/types.ts`, info banner + tooltip in `InkCoveragePage.tsx`, EN+SR strings in `translations.ts`.

**D. Memory** → update `mem://features/ink-coverage-analysis` with the new architecture (browser → edge function → Render microservice → native gs).

### Cost & uptime

- Render free: 750 hrs/mo. UptimeRobot ping every 5 min keeps the container warm 24/7 = 720 hrs/mo. Safe.
- UptimeRobot free: up to 50 monitors at 5-min intervals.
- Total: **$0/month, no cold starts**.

### Risk & rollback

- Microservice down → edge function returns 503 → frontend automatically falls back to WASM `inkcov`. No outage.
- Wrong secrets → frontend shows toast "Remote Press K unavailable, using WASM fallback".

### Delivery sequence

1. I generate the zip + write deploy instructions in chat.
2. **You deploy** to Render, set up UptimeRobot, send me the URL.
3. I prompt for the two secrets.
4. I deploy the edge function + ship the frontend changes.
5. Re-run `book.pdf`, compare to APFill, confirm parity.

