# TeamManager Community

**TeamManager** is an open-source, multi-tenant team operations, task scheduling, and capacity planning web application built with Next.js 16 (App Router), React 19, Tailwind CSS v4, Prisma ORM, and MySQL / MariaDB.

---

## Key Features

- **Multi-Tenant Isolation**: Supports multiple independent companies, sites, and teams on a single deployment with strict tenant data boundaries.
- **Five-Tier Access Model**:
  - **`USER`**: Access to assigned and collaborated tasks, personal schedule, annual leave, and direct team memberships.
  - **`TEAM LEADER`**: Team-scoped leadership via `TeamMember.isLeader`. Enables task allocation, rebalancing, confidential task visibility, shift editing, and skill management within led teams without company-wide admin privileges. Supports multiple co-leaders per team.
  - **`MANAGER`**: Company-wide operational control across all team boards, task reallocation, confidential items, Smart Rebalancer, Reassign Day, company productivity reports, and appointing Team Leaders.
  - **`COMPANY_ADMIN`**: Full administrative control over company sites, users, teams, categories, processes, and skills, with self-demotion and self-removal safeguards.
  - **`SUPER_ADMIN`**: Platform-level administration for provisioning companies, archiving tasks, publishing platform changelog updates, and managing global administrators.
- **Today's Plan vs Actual & Task Backlog**: Daily planning view comparing planned work against actual progress, paired with Kanban and List backlog views.
- **JIT Recurring Tasks & Automatic Overdue Rollover**: Recurring tasks (Daily, Mon–Fri, Weekends, Weekly, Monthly) are materialised just-in-time when boards or schedules are loaded, alongside automatic overdue task rollover—no external cron job required.
- **Task Dependencies, Collaborators & Confidential Tasks**: Link blocking/dependent tasks, add cross-functional collaborators, attach files, and restrict sensitive items with confidential task flags.
- **Workload & Capacity Tracking**: Live capacity utilisation tracking (`<70%` optimal, `70–95%` near capacity, `>95%` overloaded) with member timeline drill-downs.
- **Smart Rebalancer & Reassign Day**: Heuristic workload balancing that identifies overloaded members and moves pending tasks to available teammates with matching skills, plus one-click day-level task reassignment for absences.
- **Skills Matrix**: Company-scoped skill definitions, member proficiency levels, and task-to-member skill compatibility checks.
- **Team Channels & Notification Hub**: Team discussion channels with `@mentions` and a slide-out notification drawer for assignments, reallocations, and mentions.
- **Annual Leave Tracking**: Leave request and approval tracking factored directly into team capacity and reassignment workflows.
- **Calendar & Live iCal Feeds**: Interactive day, week, and month views powered by FullCalendar, with 1-click Google Calendar export and tokenised RFC 5545 `.ics` subscription feeds.
- **Productivity Reports with Excel Export**: Role-scoped reporting dashboards (`USER`, `TEAM LEADER`, `MANAGER`, `COMPANY_ADMIN`, `SUPER_ADMIN`) with `.xlsx` spreadsheet export.
- **Accessibility Preferences & Platform What's New**: User-level accessibility display preferences and a built-in platform changelog modal for release notes.
- **Optional SMTP Notifications**: Opt-in email delivery via Nodemailer for notifications and contact enquiries.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 16 (App Router) |
| **UI Library** | React 19 + Lucide Icons |
| **Styling** | Tailwind CSS v4 |
| **Database & ORM** | MySQL 8 / MariaDB + Prisma ORM 5 |
| **Authentication** | NextAuth.js v5 (Google OAuth, Microsoft Entra ID, GitHub SSO) |
| **Testing** | Vitest 2 + React Testing Library |
| **Runtime** | Node.js `>=22.0.0` |
| **Containerisation** | Docker (multi-stage standalone build) |

---

## Role-Based Access Control (RBAC) Matrix

| Feature / Action | USER | TEAM LEADER | MANAGER | COMPANY ADMIN | SUPER ADMIN |
|---|:---:|:---:|:---:|:---:|:---:|
| **Today's Plan, Assigned Tasks & Personal Calendar** | Yes | Yes | Yes | Yes | Yes |
| **Update Task Status, Dependencies & Comments** | Yes | Yes | Yes | Yes | Yes |
| **Team Board, Channels & Capacity View** | Member Teams | Member Teams | All Company Teams | All Company Teams | Global Platform |
| **Allocate & Reassign Tasks / Reassign Day** | Self / Same Team | Led Teams | Company-Wide | Company-Wide | Company-Wide |
| **View Confidential Tasks** | Assigned Only | Led Teams | Company-Wide | Company-Wide | Global |
| **Smart Workload Rebalancer** | No | Led Teams | Company-Wide | Company-Wide | Global |
| **Edit Team Details (Name, Icon)** | No | Led Teams | Yes | Yes | Yes |
| **Assign / Promote Team Leaders** | No | No | Yes | Yes | Yes |
| **Manage Member Shifts & Skills Matrix** | No | Led Teams | Yes | Yes | Yes |
| **Approve Annual Leave** | No | Led Teams | Yes | Yes | Yes |
| **Productivity Reports & Excel Export** | Personal Only | Led Teams + Self | Company-Wide | Company-Wide | Global Platform |
| **Manage Company Users & Sites** | No | No | No | Yes | Yes |
| **Manage Multiple Companies & Platform Changelog** | No | No | No | No | Yes |

---

## Environment Variables

Copy `.env.example` to `.env.local` (or configure these variables in your hosting environment):

```env
# Database Configuration (MySQL 8 / MariaDB)
DATABASE_URL="mysql://user:password@localhost:3306/teammanager"

# NextAuth v5 Configuration
AUTH_SECRET="your-32-character-random-secret"
AUTH_URL="http://localhost:3000"

# Google OAuth
AUTH_GOOGLE_ID="your-google-client-id"
AUTH_GOOGLE_SECRET="your-google-client-secret"

# Microsoft Entra ID (Azure AD) OAuth (optional)
AUTH_MICROSOFT_ENTRA_ID_ID="your-microsoft-entra-id-client-id"
AUTH_MICROSOFT_ENTRA_ID_SECRET="your-microsoft-entra-id-client-secret"
AUTH_MICROSOFT_ENTRA_ID_TENANT_ID="common"

# GitHub OAuth (optional)
AUTH_GITHUB_ID="your-github-client-id"
AUTH_GITHUB_SECRET="your-github-client-secret"

# Root Platform Administrator Bootstrap Email
ADMIN_EMAIL=admin@example.com

# Optional SMTP / Contact Email Configuration
EMAIL_ENABLED=false
SMTP_HOST=localhost
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=no-reply@example.com
CONTACT_ENQUIRY_EMAIL=contact@example.com
```

---

## Getting Started

### 1. Prerequisites
- **Node.js**: `>=22.0.0`
- **MySQL / MariaDB**: `>=8.0` / `>=10.5`
- **npm**: `>=10.0`

### 2. Installation
```bash
# Clone the repository
git clone https://github.com/liam-mccauley/TeamManager-Community.git
cd TeamManager-Community

# Install dependencies
npm install
```

### 3. Database Initialisation & Migrations
```bash
# Apply migrations to your database
npx prisma migrate deploy

# (Optional) Seed the default company and Super Admin
npx prisma db seed

# (Optional) Seed sample logistics demo data for local evaluation
npm run seed:demo
```

### 4. Running the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to access the application.

---

## Testing & Type Checking

```bash
# Run TypeScript type checking and the Vitest suite
npm test

# Run tests in watch mode
npm run test:watch

# Validate TypeScript compilation without emitting output
npm run typecheck
```

---

## Docker Deployment

TeamManager ships with a multi-stage `Dockerfile` and `docker-entrypoint.sh` that applies pending Prisma migrations on startup before launching the optimised standalone Next.js server.

```bash
# Build the Docker image
docker build -t teammanager-community:latest .

# Run the container
docker run -d \
  -p 3000:3000 \
  --name teammanager-community \
  -e DATABASE_URL="mysql://user:pass@db:3306/teammanager" \
  -e AUTH_SECRET="your-secret" \
  -e AUTH_URL="https://tasks.example.com" \
  -e ADMIN_EMAIL="admin@example.com" \
  -e AUTH_GOOGLE_ID="your-client-id" \
  -e AUTH_GOOGLE_SECRET="your-client-secret" \
  teammanager-community:latest
```

---

## Project Structure

```text
├── prisma/
│   ├── schema.prisma          # Multi-tenant MySQL/MariaDB data model
│   ├── migrations/            # Versioned Prisma migrations
│   └── seed.ts                # Default company, site, and Super Admin bootstrap
├── src/
│   ├── app/
│   │   ├── (dashboard)/       # Authenticated workspace pages (Today, Backlog, Teams, Reports, Admin)
│   │   ├── api/               # REST route handlers (tasks, teams, calendar feeds, reports, admin)
│   │   ├── login/             # OAuth sign-in page
│   │   └── unauthorised/      # Access-denied landing page
│   ├── components/            # Shared UI, board, calendar, and layout components
│   ├── lib/                   # Auth helpers, Prisma client, JIT recurrence, rebalancer, calendar & email
│   ├── scripts/               # Demo data seeding and admin whitelist CLI utilities
│   ├── __tests__/             # Vitest unit, UI, page, security, and e2e tests
│   └── middleware.ts          # Edge-safe NextAuth route protection
├── docker-entrypoint.sh       # Container startup migration + server launch script
├── next.config.ts             # Standalone build, security headers, and dynamic Server Action origins
└── polyfill.js                # Runtime compatibility shims
```

---

## License

[MIT](LICENSE)
