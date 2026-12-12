# Bug fixes and remaining work

- Search previously accepted requests and created jobs that could never be processed. Until a worker is implemented, the API validates input and returns a clear 503. `backend/tests/app.test.ts` covers this behavior. Existing jobs are not deleted.
- Pakistani local and international phone formats now normalize consistently. Deduplication requires a matching name plus phone or address, and conflicting addresses prevent automatic merging. This is deliberately conservative and is not yet connected to persistence.
- URL normalization accepts only HTTP(S) URLs without embedded credentials. This reduces unsafe link schemes, but does not constitute an SSRF defense for server-side scraping.
