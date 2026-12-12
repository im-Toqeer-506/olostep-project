# Testing and security

Automated tests cover liveness/readiness, search schema validation, normalization, duplicate protection, and score explanations. Live connection and Olostep experiments are separate scripts and require credentials.

Environment values are validated by Zod and never returned in HTTP responses. Request bodies are limited, CORS is configured to the client origin, API requests are rate-limited, URLs are validated before normalization, and external calls use timeouts. Credentials stay backend-only.
