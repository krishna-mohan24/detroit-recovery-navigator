# Frontend

```bash
npm install
npm run dev          # http://localhost:5173, calls the API on :8000
```

Copy `.env.example` to `.env` to change the API URL, or set `VITE_USE_MOCK=true` to run on `tasks/demo_claim.json` only.
If the API is down, the app falls back to Denise's demo claim and shows a banner.
