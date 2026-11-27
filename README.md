# QuickDB Backend

The backend API for QuickDB, providing authentication, database management, and dynamic data handling capabilities.

**Live URL:** [https://quickdb-backend.onrender.com](https://quickdb-backend.onrender.com)

[System design diagrams](docs/architecture.md) — architecture, UML class, crow’s-foot ER, request sequence, and activity.

## Features

- **Authentication**: JWT-based authentication for secure access.
- **Database Operations**: CRUD operations for user-created databases.
- **Table Management**: Dynamic schema management for tables within databases.
- **Data API**: Generic endpoints to read and write data to user-defined tables.
- **Cascade Delete**: Automatically cleans up related tables and records when a database is deleted.

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL (via Prisma ORM)
- **ORM**: Prisma
- **Authentication**: JSON Web Tokens (JWT) & bcryptjs

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- PostgreSQL database

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd QuickDB/backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the root directory with the following variables:
   ```env
   PORT=5000
   DATABASE_URL="postgresql://user:password@host:port/dbname?schema=public"
   JWT_SECRET="your_jwt_secret_key"
   ```

4. Generate Prisma client:
   ```bash
   npm run prisma:generate
   ```

5. Apply the checked-in migrations:
   ```bash
   npx prisma migrate deploy
   ```

6. Start the server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev`: Start the server in development mode.
- `npm start`: Start the server in production mode.
- `npm test`: Run the unit tests without a database.
- `npm run test:integration`: Test the API over HTTP using a disposable PostgreSQL database.
- `npm run typecheck`: Check the backend TypeScript source.
- `npm run prisma:generate`: Generate the Prisma client.
- `npm run prisma:studio`: Open Prisma Studio to view data.

## Testing and CI

GitHub Actions runs the type check, unit tests, and API integration tests on pull requests and pushes to `main`. The integration tests check record permissions and dashboard totals using a fresh PostgreSQL database created for the run. Open the **Actions** tab on GitHub to see each step and its logs.

To run the API tests locally, create an empty local PostgreSQL database named `quickdb_test` and set `TEST_DATABASE_URL` to its connection URL. Then run:

```bash
npm run prisma:generate
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
npm run test:integration
```

## API Endpoints

### Auth
- `POST /api/auth/register`: Register a new user.
- `POST /api/auth/login`: Login and receive a token.
- `POST /api/auth/logout`: Revoke the current bearer session.

Browser sessions expire after seven days. Login and registration are rate limited by client IP. Login also has a separate limit by email. The server returns `429` with `Retry-After` when a limit is reached.

### Databases
- `GET /api/databases`: List user databases (supports pagination, search, sorting).
- `GET /api/databases/stats`: Count all databases and tables owned by the signed-in user.
- `POST /api/databases`: Create a new database.
- `GET /api/databases/:id`: Get database details.
- `DELETE /api/databases/:id`: Delete a database.

### Tables
- `GET /api/tables`: List tables in a database.
- `POST /api/tables`: Create a new table.
- `DELETE /api/tables/:id`: Delete a table.

### Data
- `GET /api/data/:tableId/records`: List records in a table.
- `POST /api/data/:tableId/records`: Add a record to a table.
- `GET`, `PUT`, `DELETE /api/data/:tableId/records/:id`: Read, replace, or delete a record.

Record endpoints accept a dashboard bearer token or the `x-api-key` header. API keys only work on granted tables. Read-only keys can retrieve records. A read-write key is required to create, replace, or delete records. An invalid or revoked key returns `401`. A valid key without the required permission returns `403`. Use API keys from server-side code. Management endpoints require a dashboard bearer token.

### API keys
- `POST /api/keys`: Create a key with `name`, `tableId`, and `access` (`read` or `read-write`, default `read`). The `key` field contains the secret and is returned on creation only.
- `GET /api/keys`: List key metadata, including `keyPrefix` and each table grant.
- `GET /api/keys/tables?after=<id>`: List tables eligible for a grant. Use the returned `nextAfter` to request another page.
- `DELETE /api/keys/:id`: Revoke a key.

The API-key migrations convert existing plaintext keys to digests and grant each existing key read-write access to the owner's current tables. Tables created later require a new key. If the database was initialized with `prisma db push`, verify and baseline its migration history first. Stop the previous backend, run the migrations, then start the new backend with its regenerated Prisma client. Release the API keys page alongside the backend and rotate keys that were previously exposed in the dashboard or docs.
