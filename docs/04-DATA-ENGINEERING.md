# Data engineering

The planned pipeline is discovery → extraction → Zod validation → normalization → duplicate check → optional geocoding → persistence → relevance score → cache. This checkpoint implements normalizers, conservative duplicate logic, and deterministic relevance scoring. A shared brand name alone never merges businesses; a normalized phone or matching normalized name plus address is required.

Scraped material will be treated as untrusted input. Coordinates will only be persisted from a reliable source or a future geocoder response.
