# Architecture

The application is a Next.js full-stack app in `apps/web`: App Router pages render the UI, and Route Handlers under `src/app/api/[...path]/route.ts` serve the JSON and file APIs. The server runs on Node.js and accesses PostgreSQL through Prisma.

`packages/shared` contains validation schemas and domain rules shared by the browser and server. `prisma/` contains the database schema, versioned migrations, seed, and SQL constraints that Prisma cannot express.

## Authentication and authorization

The server issues an opaque token in an httpOnly cookie and stores only its SHA-256 hash in the database. Every API request verifies the session against the database, then checks the required role. Operator queries are scoped to the authenticated user id from the session.

## Data integrity

Critical state transitions use version-checked updates and Prisma transactions. The database migration adds partial unique indexes for active vehicle assignments and triggers that protect immutable scan, closure, audit, and location history.

## Project layout

- `apps/web`: Next.js pages, responsive UI, API Route Handler, and server-side business services.
- `packages/shared`: shared types, schemas, and pure business rules.
- `prisma`: PostgreSQL schema, migrations, and initial admin/location seed.
