# API documentation

`GET /health` is a credential-free liveness probe. `GET /ready` reports MongoDB, Redis, Olostep configuration, and returns 503 until required dependencies are ready.

Available base endpoints are `/api/v1/search`, `/api/v1/search/:id`, `/api/v1/search/:id/results`, `/api/v1/businesses`, `/api/v1/businesses/nearby`, `/api/v1/businesses/:id`, `/api/v1/categories`, `/api/v1/analytics/area`, and `/api/v1/leads`. JSON responses use `{ data }`; failures use `{ error: { message } }`.
