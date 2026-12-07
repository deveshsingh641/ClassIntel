# ClassIntel

Explore student feedback by lecture. Start with sentiment trends, then ask a question to find the comments behind a pattern.

**[Open ClassIntel](https://lecture-feedback-system.vercel.app)** · React · TypeScript · Express · MongoDB

![ClassIntel illustrative workflow](./walkthroughs/ClassIntel.svg)

## How feedback becomes an answer

```mermaid
flowchart TD
  A[Student feedback] --> B[Express API]
  B --> C[(MongoDB)]
  C --> D[Sentiment trends]
  C --> E[Relevant comments]
  E --> F[Answer to an instructor question]
  D --> G[React dashboard]
  F --> G
```

## Local development

Install Node.js and npm. Configure `MONGODB_URI` in a local `.env` at the repository root using a development database. Keep credentials out of version control.

```sh
npm install
npm --prefix frontend install
npm --prefix backend install
npm run dev
```

Open the URL printed by Vite. The development script starts the backend on port 5001. Use synthetic feedback for testing.

## Developer guide

| Task | Location or command |
| --- | --- |
| Inspect the UI | [Frontend](./frontend/) |
| Trace API startup | [Backend entry point](./backend/index.ts) |
| Inspect database configuration | [Connection setup](./backend/db.ts) |
| Type-check both apps | `npm run check` |
| Build the frontend | `npm run build:frontend` |
| Build the backend | `npm run build:backend` |
