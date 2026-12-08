# ClassIntel

> Classroom Feedback & Academic Performance Analytics Platform

ClassIntel is a full-stack web application built for academic institutions to collect structured student feedback (text, voice, and anonymous QR reviews), track attendance check-ins, manage quizzes and assignments, surface early student-risk indicators, and index study materials for quick search.

---

## Key Features

- **Role-Based Portals**: Dedicated workflows and RBAC permissions for **Students**, **Faculty**, and **Administrators**.
- **Feedback & Sentiment Intelligence**: Multi-channel feedback (named, anonymous, Web Speech voice input, and login-free QR links) paired with lexicon-based sentiment scoring, topic clustering, alerts, and weekly digests.
- **Session Attendance Verification**: Time-bounded 6-digit check-in codes with duplicate/proxy checks and per-subject attendance analytics.
- **Course Materials RAG Assistant**: Upload PDF, TXT, or Markdown notes for chunked indexing, keyword relevance ranking, and quiz generation.
- **Assessments & Doubt Resolution**: Timed proctored quizzes (tab-switch & copy/paste telemetry), graded assignment workflows, and a teacher-student Doubt Wall with SLA tracking.
- **Admin Governance**: Bulk CSV onboarding for faculty and students, department management, flagged feedback moderation queue, and audit logging.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide Icons, TanStack Query, Wouter, Recharts
- **Backend**: Node.js, Express.js, TypeScript, Mongoose ODM, Zod
- **Database**: MongoDB
- **Authentication**: JWT with per-token JTI revocation and `bcryptjs` password hashing

---

## Getting Started

### Prerequisites

- Node.js (v18 or later)
- MongoDB running locally (port `27017`) or a MongoDB Atlas connection string

### Installation

1. Install root, backend, and frontend dependencies:
   ```bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   ```

2. Configure environment variables in `.env` at the repository root:
   ```env
   PORT=5001
   BACKEND_PORT=5001
   MONGODB_URI=mongodb://127.0.0.1:27017/classintel
   SESSION_SECRET=your-secure-jwt-secret-key
   NODE_ENV=development
   ```

3. Seed demo institutional data (optional):
   ```bash
   npm run db:seed
   ```

4. Start the development servers:
   ```bash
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

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Runs backend and frontend concurrently |
| `npm run check` | Runs TypeScript typechecks on backend and frontend |
| `npm run build` | Builds frontend bundle and packages backend server |
| `npm run start` | Runs the production server from `backend/dist` |
| `npm run db:seed` | Seeds initial faculty, students, feedback, and quizzes |

---

## License

Licensed under the MIT License. See [ATTRIBUTION.md](ATTRIBUTION.md) for third-party open-source notices.
