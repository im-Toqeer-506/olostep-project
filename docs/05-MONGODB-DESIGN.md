# MongoDB design

Implemented collections: `businesses`, `business_sources`, `search_jobs`, `search_results`, and `saved_leads`. Businesses contain nullable public fields, timestamps, discovery dates, and source-backed verification state. Indexes cover category, area, normalized-name/address duplicate candidates, phone candidates, and sparse GeoJSON `2dsphere` queries. Search-specific relevance belongs in `search_results`, not on a business record.

Mongoose connects to the dedicated `shoptrace_pk` database and never runs destructive operations.
