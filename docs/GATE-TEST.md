# Gate test: Lahore grocery query

Run on 13 Dec 2026, before any UI work, to decide whether the source-mix close is the demo's headline or whether it needs an absence claim.

## The live provider run

```bash
cd backend && npm run gate-test
```

- Query: `grocery stores in Johar Town, Lahore, Pakistan`
- Result: **12 links, 9 unique hosts**, in **5.4 s**, **15 Olostep credits**
- Raw response: `backend/var/gate-test.json`
- The provider returned the whole set at once. Verification is what takes time, and it runs on our side.

## Verification replay

The same 12 URLs were fetched and checked by this machine (`npm run record:fixture`), which produced `frontend/public/recorded-run.json`. The fixture is a real recorded run, not a mock.

| Source | Kind | Machine-checked result |
| --- | --- | --- |
| grocer.pk (×4) | directory | verified 200 |
| pk.locale.online | directory | blocked 403 |
| cards.keenable.ai | directory | verified 200 |
| restomart.pk | directory | verified 200 |
| markaz.pk | directory | verified 200 |
| gogrocer.pk | official | verified 200 |
| wbm.com.pk | official | verified 200 |
| google.com (maps) | other | verified 200 |
| hr.airbnb.com | other | verified 200 |

Measured mix: **8 directory/social · 2 official · 2 other**, with **11 live · 1 blocked · 0 dead**. One host (`grocer.pk`) supplied four of the twelve cards.

## Google comparison

A Google search for the same query surfaced these top hosts: `restomart.pk`, `grocer.pk`, `exa.ai`, `alfatah.pk`, `areej.com.pk`.

- Host overlap with the Olostep set: **2 of 9 (~22%)**
- Overlap is below the 80% kill threshold, so the wall is not a slower Google. It also returned sources Google's first page did not (`gogrocer.pk`, `wbm.com.pk`, `markaz.pk`, `keenable.ai`).
- No absence claim is needed. The close leads with the source-mix ratio.

## Decision

1. Keep the source-mix close: **directory/social vs official**, with dead and blocked reported separately.
2. Do not claim a business is absent because it is not in the wall.
3. Keep the recorded fallback from this run: it is labelled "Recorded run" in the UI, with its timestamp.

## Reproduce

```bash
# One live provider call (costs credits; needs OLOSTEP_API_KEY)
cd backend && npm run gate-test

# Re-verify the stored links and rebuild the recorded fallback (no provider credits)
npm run record:fixture
```

`record:fixture` reads `backend/var/gate-test.json` and writes `frontend/public/recorded-run.json`.
