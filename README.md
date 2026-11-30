# Kestrel Hire

Kestrel Hire is a multi-tenant recruitment workspace for managing job openings, candidate applications, résumé processing, interview assignments, feedback, notifications, and webhooks. It is built with React, Node.js/Express, TypeScript, Prisma, and MySQL.

## Run the complete application

The supported submission setup uses Docker only. You do not need Node.js, npm, Make, or a separately installed database on the host.

### Prerequisites

- Ubuntu 24.04 or a compatible Linux host
- Docker Engine 27 or later
- Docker Compose v2 (`docker compose`)
- Network access to pull the images and install npm packages during the first build

On Linux, if Docker reports permission denied for `/var/run/docker.sock`, run the commands below with `sudo` (for example, `sudo docker compose up --build -d`).

### First startup

From the repository root:

```bash
cp .env.example .env   # optional; Compose defaults also work
docker compose up --build -d
docker compose ps
```

Compose starts MySQL, RustFS (S3-compatible résumé storage), Mailpit, the API, the worker, and the frontend. The `db-setup` service applies the Prisma schema and seeds the demo data on a fresh database. The `minio-init` service creates the résumé bucket. Wait until MySQL and object storage are healthy and the setup services have exited successfully:

```bash
docker compose ps -a
docker compose logs --tail=100 db-setup minio-init api worker frontend
```

The demo seed can also be invoked explicitly after the stack is running:

```bash
docker compose run --rm db-setup
```

Seeding is skipped when organisations already exist. To start over with a clean database and résumé store, use `docker compose down -v` before starting again; this deletes the persisted local data.

### Local URLs

| Service | URL |
| --- | --- |
| Kestrel Hire frontend | [http://localhost:3000](http://localhost:3000) |
| API | [http://localhost:5000](http://localhost:5000) |
| API health check | [http://localhost:5000/api/health/healthcheck](http://localhost:5000/api/health/healthcheck) |
| Swagger API docs | [http://localhost:5000/api/v1/docs](http://localhost:5000/api/v1/docs) |
| RustFS S3 API | [http://localhost:9000](http://localhost:9000) |
| RustFS console | [http://localhost:9001](http://localhost:9001) |
| Mailpit inbox | [http://localhost:8025](http://localhost:8025) |

RustFS console credentials default to `minioadmin` / `minioadmin-local-password`. They can be changed in `.env`.

## Demo accounts

All seeded users use the development-only password `password123`.

| Organisation | Role | Email |
| --- | --- | --- |
| Acme Technologies | Admin | `admin@acme.test` |
| Acme Technologies | Recruiter | `recruiter@acme.test` |
| Acme Technologies | Interviewer | `interviewer@acme.test` |
| Bright Labs | Admin | `admin@bright.test` |
| Bright Labs | Recruiter | `recruiter@bright.test` |
| Bright Labs | Interviewer | `interviewer@bright.test` |

## Suggested evaluation walkthrough

Use the demo accounts above to check the role-based workflows:

1. **Admin:** sign in, inspect the organisation’s users and settings, and open Integrations to review webhooks and delivery history.
2. **Recruiter:** review the seeded jobs and applications; create an application with a job, candidate, and résumé; open the application; assign an active interviewer; then move it through permitted stages. Rejection requires a reason.
3. **Interviewer:** sign in and review assigned interview work; open an assigned application and submit feedback when it is in the Interview stage.
4. **Email:** after assigning an interviewer or triggering a supported notification, inspect the message in Mailpit.
5. **Tenant separation:** compare Acme and Bright Labs accounts and verify each organisation sees its own records.
6. **API:** use Swagger at `/api/v1/docs` to inspect the documented endpoints. Authenticated endpoints require the bearer token returned by login.

The stage workflow requires an active interviewer assignment before an application can enter the Interview stage. Settings, Integrations, and Activity log are admin-only.

## Verification commands

Run the API test suite and package builds from the repository root:

```bash
(cd api && npm ci && npm test)
(cd worker && npm ci && npm run build)
(cd frontend && npm ci && npm run build)
docker compose config --quiet
docker compose build api worker frontend
```

The API suite currently contains 8 integration-focused tests. The worker and frontend do not currently contain automated test files; their build commands are the available package checks. The frontend and worker builds pass. The API's strict `npm run build` currently reports TypeScript errors in existing modules; the Docker API image runs the development entry point with `ts-node-dev --transpile-only`. This remains a known limitation and is not hidden by the checks above.

To inspect a running stack:

```bash
docker compose ps
docker compose logs -f api worker
```

To stop the services while preserving database and résumé data:

```bash
docker compose down
```

## Configuration

Copy `.env.example` to `.env` to override the local Compose defaults. The variables cover MySQL credentials and ports, API/frontend ports, RustFS credentials and bucket, JWT secret, application URLs, and log level. Keep local `.env` files out of submissions; `.env.example` contains development defaults only.

## Repository layout

```text
api/                 Express API, Prisma schema, seed, and API tests
frontend/            React + TypeScript application
worker/              Background notifications and webhook delivery
samples/             Sample résumé files for local evaluation
docker-compose.yml   Complete local stack
.env.example         Local Compose configuration template
Kestrel_Hire_PRD_AI_Agent.md  Product requirements and acceptance criteria
```

## Notes and known limitations

- Compose is configured for local development and evaluation, not production deployment.
- Demo credentials and local secrets are development-only. Replace them before any shared or production deployment.
- Résumé extraction supports text-based PDFs up to 10 MB; scanned/image-only PDFs and external OCR are out of scope. Extraction uses local PDF text extraction and heuristic matching.
- Extraction confidence values are rule-based indicators, not calibrated probabilities.
- Dashboard metrics are scoped by tenant and role. Stale applications use business days and the organisation threshold.
- Webhook failures do not roll back stage changes; the worker retries eligible deliveries. Webhook payloads exclude government IDs, passwords, tokens, and résumé contents.
- Government IDs are encrypted and available only to Admins and the owning Recruiter; they are excluded from lists and outbound notifications.
- API strict TypeScript compilation has outstanding errors, as noted under Verification commands.

