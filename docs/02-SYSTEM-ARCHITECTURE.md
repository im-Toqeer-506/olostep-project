# System architecture

```mermaid
flowchart LR
  UI[Next.js dashboard] --> API[Express routes]
  API --> S[Services]
  S --> R[Repositories / Mongoose]
  R --> M[(MongoDB)]
  S --> C[(Redis cache)]
  S --> O[Olostep]
```

The backend is a modular monolith. MongoDB is the persistent source of truth; Redis is optional cache/coordination infrastructure. Integration code is kept outside routes so external response formats cannot leak into application modules.
