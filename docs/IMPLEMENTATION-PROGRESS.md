# Implementation progress

## Completed in this checkpoint

- Phase 0 monorepo: workspaces, TypeScript, environment templates, safe ignore rules, dev/build/test commands.
- Phase 1: Mongoose and ioredis connectors, Zod environment validation, centralized errors, rate limiting, health/readiness, core MongoDB models and indexes.
- Phase 2: Olostep documentation review, authenticated timeout-bound client, budget-aware live experiment script, and research record.
- Initial Next.js Business Finder shell connected to the search-job endpoint.

## Not yet implemented

Persistent worker claiming, provider-to-business extraction, geocoding, full cache hydration, map, and real result/profile views. These require review of an authenticated Olostep response before schema mapping.

## Connection status

MongoDB connectivity is verified against the configured dedicated ShopTrace database. Upstash Redis connectivity is verified over TLS with `PING` and an automatically expiring `shoptrace:v1:connection-check:*` key. One Olostep search succeeded and reported 15 credits consumed; individual source pages and structured extraction remain untested. Secrets are stored only in the ignored `backend/.env` file and are never documented or returned by the API.

## Validation results

- `npm run typecheck` — passed for backend and frontend.
- `npm test` — passed: 2 files and 6 tests.
- `npm run build` — passed for backend and optimized Next.js production build.
- `npm run test:connections -w backend` — MongoDB connected; Redis TLS ping and expiring-key check passed.

Phase 2 experiment: three additional Olostep requests were attempted; two reported 15 credits each and one response failed validation because of a null title. Response validation has been corrected. The configured three-request experiment budget was exhausted before page extraction. The discovery worker, persistence pipeline, and end-to-end cache verification remain outstanding.

## Product audit

See `PRODUCT-AUDIT.md`, `BUG-FIXES.md`, `TESTING-REPORT.md` and `KNOWN-LIMITATIONS.md`. Search now responds 503 instead of creating jobs that cannot finish. Phone normalization, duplicate checks and URL normalization have regression coverage. The complete product and requested end-to-end workflows remain unfinished.

## Source discovery update

The 503 was replaced by a MongoDB-backed worker that performs one Olostep search per newly queued request, saves returned public source links in the job, and reuses completed searches for 24 hours (Redis caches references for 30 minutes). Interrupted jobs are marked failed instead of automatically retrying billable calls. Only newly requested source-discovery jobs are processed; old pending jobs are not automatically launched. The frontend polls status and presents links as unverified sources, not business records. Business extraction, evidence persistence, relevance scoring and maps are still missing. The worker and live cache flow have not been verified against a live Olostep request because the previously configured experiment budget was exhausted. Automated tests (9), type checks and builds passed; the search route test uses a mock.
