# Redis caching

The cache helper implements safe cache-aside primitives. Keys are versioned and namespaced as `shoptrace:v1:<namespace>:<sha256>`, avoiding raw potentially sensitive query strings. Reads and writes degrade safely when Redis is absent. No flush commands are used.

Search creation currently caches a job reference. The next phase will hydrate cached completed result sets from MongoDB before scheduling a new provider call.
