# ShopTrace PK

ShopTrace PK is an early-stage retail discovery tool for distribution teams seeking publicly listed businesses in Lahore, Pakistan. It provides a Next.js dashboard and an Express API that creates source-discovery jobs through Olostep, then presents the returned public links for review.

> **Project status:** foundation / active development. The current workflow discovers *unverified source links*, not verified business records. See [Known limitations](#known-limitations) before deploying it anywhere public.

## What it includes

- A Business Finder UI for product, area, and category-based discovery requests.
- A persistent MongoDB-backed search-job workflow, with status polling from the frontend.
- Olostep integration with request budgeting and time-bounded calls.
- Redis caching of completed discovery-job references; completed jobs are reusable for 24 hours.
- Express health and readiness probes, request IDs, CORS, rate limiting, and centralized error responses.
- Initial models and API foundations for businesses, categories, analytics, and saved leads.

## Stack

- **Frontend:** Next.js 15, React 19, TypeScript
- **Backend:** Express 5, TypeScript, Zod
- **Data:** MongoDB (Mongoose) and Redis (ioredis)
- **Discovery provider:** Olostep
- **Tooling:** npm workspaces, Vitest, TSX

## Prerequisites

- Node.js 20 or later
- npm 10 or later
- MongoDB instance
- Redis instance
- Olostep API key for live source discovery

## Quick start

Install workspace dependencies from the repository root:

```bash
npm install
```

Create the local environment files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Update `backend/.env` with at least the following values:

```dotenv
MONGODB_URI=mongodb://...
REDIS_URL=redis://...
OLOSTEP_API_KEY=...
CLIENT_URL=http://localhost:3000
```

Start the API and web app together:

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). The API listens on `http://localhost:5000` by default.

`NEXT_PUBLIC_API_URL` in `frontend/.env.local` defaults to `http://localhost:5000/api/v1`; only change it when the API is hosted elsewhere.

## Configuration

All backend configuration is server-side and belongs in `backend/.env`, which is intentionally ignored by Git.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | Runtime environment (`development`, `test`, or `production`) |
| `PORT` | No | `5000` | API port |
| `MONGODB_URI` | For readiness / persistence | — | MongoDB connection string |
| `REDIS_URL` | For readiness / caching | — | Redis connection string |
| `OLOSTEP_API_KEY` | For discovery | — | Olostep credential |
| `CLIENT_URL` | No | `http://localhost:3000` | Allowed browser origin |
| `SEARCH_CACHE_TTL` | No | `1800` | Source-search cache TTL in seconds |
| `BUSINESS_CACHE_TTL` | No | `3600` | Business cache TTL in seconds |
| `ANALYTICS_CACHE_TTL` | No | `3600` | Analytics cache TTL in seconds |
| `OLOSTEP_REQUEST_BUDGET` | No | `3` | Maximum external calls for an experiment (1–10) |
| `GEMINI_API_KEY` | No | — | Reserved for future functionality |

An API process can start without these integrations, but `/ready` remains unavailable and discovery cannot run without an Olostep key. MongoDB is needed to persist and process discovery jobs; Redis is used for caching and is bypassed when unavailable.

## Common commands

Run these from the repository root:

```bash
npm run dev        # start backend and frontend in watch mode
npm run build      # build both workspaces
npm run typecheck  # type-check both workspaces
npm test           # run backend tests
```

Backend-only helpers:

```bash
npm run test:connections -w backend  # verify configured MongoDB and Redis connections
npm run test:olostep -w backend      # run the Olostep experiment script
```

The Olostep helper may consume provider credits. Check the request budget and use an appropriate credential before running it.

## API overview

All versioned endpoints are under `/api/v1`. Successful JSON responses use `{ "data": ... }`; errors use `{ "error": { "message": ... } }`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Liveness check; no credentials or infrastructure required |
| `GET` | `/ready` | Dependency/configuration readiness check |
| `POST` | `/api/v1/search` | Create or reuse a source-discovery job |
| `GET` | `/api/v1/search/:id` | Read a discovery job and its sources/status |
| `GET` | `/api/v1/search/:id/results` | Read persisted business results (not yet populated by discovery) |
| `GET` | `/api/v1/businesses` | List stored businesses with optional filters and pagination |
| `GET` | `/api/v1/businesses/nearby` | Find stored businesses by coordinates |
| `GET` | `/api/v1/businesses/:id` | Read one stored business |
| `GET` | `/api/v1/categories` | List stored business categories |
| `GET` | `/api/v1/analytics/area?area=...` | Category counts for an area |
| `GET` / `POST` | `/api/v1/leads` | List or create saved leads |
| `GET` | `/api/v1/leads/export` | Download saved leads as CSV |

Create a discovery job:

```bash
curl -X POST http://localhost:5000/api/v1/search \
  -H 'Content-Type: application/json' \
  -d '{
    "product": "Tea",
    "city": "Lahore",
    "area": "Johar Town",
    "categories": ["Grocery stores", "General stores"]
  }'
```

The request returns a job ID and a `pending`, `processing`, `completed`, or `failed` status. Poll `GET /api/v1/search/:id` until it completes. Identical completed searches can be served from the cache or the recent-job record.

## Repository layout

```text
.
├── frontend/                 # Next.js Business Finder interface
├── backend/
│   ├── src/config/           # environment, MongoDB, and Redis setup
│   ├── src/integrations/     # Olostep client boundary
│   ├── src/modules/          # search, business, analytics, and leads APIs
│   ├── src/pipeline/         # early normalization, deduplication, relevance utilities
│   └── tests/                # backend unit/integration tests
└── docs/                     # product, architecture, API, testing, and research notes
```

## Known limitations

- Discovery returns source links only. It does not extract, verify, score, or persist business records from those links yet.
- Business Explorer, maps, lead-management UI, analytics UI, and actionable business profiles are unfinished.
- The API has no authentication or authorization. **Do not expose it publicly.**
- CSV export does not yet defend against spreadsheet formula injection.
- The live end-to-end discovery and cache flow still needs verification with an Olostep account.
- The existing relevance and duplicate-detection helpers are preliminary and are not a production-quality qualification pipeline.

See [`docs/IMPLEMENTATION-PROGRESS.md`](docs/IMPLEMENTATION-PROGRESS.md), [`docs/KNOWN-LIMITATIONS.md`](docs/KNOWN-LIMITATIONS.md), and [`docs/07-API-DOCUMENTATION.md`](docs/07-API-DOCUMENTATION.md) for implementation detail.

## Development notes

The frontend uses `.next-dev` for development and `.next` for production builds. A production build does not replace development chunks; restart the development server after changing Next.js configuration.

Secrets must stay in local environment files. Do not commit API keys, database connection strings, or provider credentials.
