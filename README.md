# ClassIntel

> Classroom Feedback & Academic Performance Analytics Platform

**[Open ClassIntel](https://lecture-feedback-system.vercel.app)** · React · TypeScript · Express · MongoDB

![ClassIntel illustrative workflow](./walkthroughs/ClassIntel.svg)

ClassIntel is a full-stack web application built for academic institutions to collect structured student feedback (text, voice, and anonymous QR reviews), verify classroom attendance, manage quizzes and assignments, surface early student-risk indicators, and index course materials for fast search.

---

## Architecture Overview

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

---

## Key Features

- **Role-Based Portals**: Dedicated workflows and RBAC permissions for **Students**, **Faculty**, and **Administrators**.
- **Feedback & Sentiment Intelligence**: Multi-channel feedback (named, anonymous, Web Speech voice input, and login-free QR links) paired with lexicon-based sentiment scoring, topic clustering, alerts, and weekly digests.
- **Session Attendance Verification**: Time-bounded 6-digit check-in codes with duplicate/proxy checks and per-subject attendance analytics.
- **Course Materials RAG Assistant**: Upload PDF, TXT, or Markdown notes for chunked indexing, keyword relevance ranking, and quiz generation.
- **Assessments & Doubt Resolution**: Timed proctored quizzes (tab-switch and copy/paste telemetry), graded assignment workflows, and a teacher-student Doubt Wall with SLA tracking.
- **Admin Governance**: Bulk CSV onboarding for faculty and students, department management, flagged feedback moderation queue, and audit logging.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide Icons, TanStack Query, Wouter, Recharts
- **Backend**: Node.js, Express.js, TypeScript, Mongoose ODM, Zod
- **Database**: MongoDB
- **Authentication**: JWT with per-token JTI revocation and `bcryptjs` password hashing

---

## Local Development

### Prerequisites

- Node.js (v18 or later)
- MongoDB running locally (`27017`) or a MongoDB Atlas connection string

### Installation

1. Install dependencies across root, frontend, and backend:
   ```sh
   npm install
   npm --prefix frontend install
   npm --prefix backend install
   ```

2. Configure environment variables in `.env` at the repository root (keep credentials out of version control):
   ```env
   PORT=5001
   BACKEND_PORT=5001
   MONGODB_URI=mongodb://127.0.0.1:27017/lecture_feedback_system
   JWT_SECRET=your-secure-jwt-secret-key
   NODE_ENV=development
   ```

3. Seed demo institutional data (optional):
   ```sh
   npm run db:seed
   ```

4. Start both servers concurrently:
   ```sh
   npm run dev
   ```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5001`

### Demo Accounts (After Seeding)

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@edu.com` | `admin123` |
| Faculty | `shweta.kaushik@college.edu` | `teacher123` |
| Student | `devesh@college.edu` | `student123` |

---

## Developer Guide

| Task | Location or command |
| --- | --- |
| Inspect the UI | [Frontend](./frontend/) |
| Trace API startup | [Backend entry point](./backend/index.ts) |
| Inspect database configuration | [Connection setup](./backend/db.ts) |
| Run dev servers | `npm run dev` |
| Type-check both apps | `npm run check` |
| Build for production | `npm run build` |
| Start production server | `npm run start` |
| Seed demo data | `npm run db:seed` |

---

## License

Licensed under the MIT License. See [ATTRIBUTION.md](ATTRIBUTION.md) for third-party open-source notices.
