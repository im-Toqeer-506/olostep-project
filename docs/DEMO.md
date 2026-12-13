# Demo runbook (3 minutes)

Pre-flight, the script, the two hostile questions, and the fallback.

## 0. Pre-flight (10 minutes before)

```bash
# services
mongosh --quiet --eval 'db.runCommand({ping:1}).ok'        # 1
redis-cli ping                                             # PONG

# API and UI, from built code — never `tsx watch`
cd backend && npm run build && node dist/src/server.js
cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:5000/api/v1 npm run build && npx next start -p 3000
```

- [ ] `curl -s localhost:5000/ready` → `"status":"ready"`
- [ ] `localhost:3000` loads; console has no errors
- [ ] `ss -ltnp | grep :5000` shows `127.0.0.1:5000`, one process
- [ ] Network check: `curl -sI https://grocer.pk | head -1` → `HTTP/2 200`
- [ ] Fallback ready: open `http://localhost:3000/?recorded=1` once, confirm the "Recorded run" banner, then go back
- [ ] Budget: **~15 credits per live run**. One rehearsal, then one real run if credits allow.

## 1. The script

| Clock | On screen | Say |
| --- | --- | --- |
| 0:00–0:25 | Home page | "Small shops in Lahore are invisible to the web. The question is not whether an AI can find them — it is whether you can trust what it found." |
| 0:25–0:40 | Click **Discover businesses** | "One live query, Johar Town, grocery. The provider returns sources; this machine checks every one." |
| 0:40–1:20 | Cards land in waves: grey → classified → green/amber/red | "Each card is a source, not a claim. Watch the badge: this one is live, this one is a login wall, this one is dead. 12 seconds in, the wall is already honest about what failed." |
| 1:20–1:50 | Counter fills, close line appears | "Here is the finding: **7 directory and social sources, 2 official sites**. The open web mostly returns aggregators. Two sources are dead, three are blocked — and blocked is not dead." |
| 1:50–2:20 | Click **Re-verify** on the dead card | "Don't take my word for it. Re-verify in front of you." (It re-fetches and updates the code and latency.) |
| 2:20–2:50 | "Open source" on one card | "Every claim is one click from its evidence. We are not asking you to trust an extraction; we are showing you the trace." |
| 2:50–3:00 | Close | "Coverage is a race we don't win. Traceability is the wedge we do." |

## 2. Hostile questions

**"Why not Google Maps?"**

> Maps answers *where is a shop*. We answer *what does the open web actually say, and can you check it*. On this query, Google's first page overlapped our sources on 2 of 9 hosts — 22%. Maps also does not show you that a source is a directory, that a page is a login wall, or that a shop's site is parked. We do, per source, with a timestamp.

**"So what? What decision does this change?"**

> If you are a distributor or a supplier, the first question is where to spend field time. This wall says: the web will mostly give you directories, not the shops themselves — so budget for phone calls and verification, not for scraping. And when a source is blocked or dead, you know before you send someone.

Do **not** claim a shop is absent because it is not on the wall. The wall is a sample of sources, not a census. The finding is the mix.

## 3. If the live run fails

1. The UI falls back automatically to `recorded-run.json` and labels it **Recorded run** with a timestamp. Keep talking: the wall is real data from the gate test.
2. If the stream dies mid-run, the wall keeps the cards already checked, then falls back after two transport errors.
3. If the backend itself is down: `?recorded=1` renders the recorded run immediately, no API needed.
4. Never present the recorded run as live. The banner is the difference.

## 4. After the pitch

- The run is at `/?job=<id>`; a refresh resumes it.
- `npm run record:fixture` (backend) rebuilds the fallback from the stored provider response — no credits.
- The gate-test numbers are in `docs/GATE-TEST.md`.
