# QuickDB system design

[Architecture](#architecture) · [UML class diagram](#uml-class-diagram) · [Crow’s-foot ER diagram](#crows-foot-er-diagram) · [Request sequence](#request-sequence) · [Activity diagram](#activity-diagram)

## Architecture

```mermaid
flowchart TD
    Browser["User’s browser"]
    Client["External API client"]
    Vercel["React and Vite frontend<br/>Vercel"]

    subgraph Backend["Express API on Render"]
        direction TB
        Routes["Routes and middleware"]
        Controllers["Controllers"]
        Services["Auth, sessions, database, table,<br/>record, and API key services"]
        Storage["Prisma client<br/>Record repository"]
        Routes --> Controllers --> Services --> Storage
        Routes -->|"Session and API key checks"| Services
        Routes -->|"Auth rate-limit counters"| Storage
    end

    Postgres[("PostgreSQL")]
    Browser -->|"Loads frontend"| Vercel
    Browser -->|"HTTPS, bearer token when signed in"| Routes
    Client -->|"Record requests with x-api-key"| Routes
    Storage --> Postgres
```

- The browser calls the API directly after loading the frontend. External clients can access records using keys scoped to a table and an access level.
- PostgreSQL stores accounts, sessions, rate-limit counters, and user data. QuickDB stores user-defined table schemas and record data as JSON inside PostgreSQL.
- GitHub Actions runs checks in both repositories. Backend integration tests use a temporary PostgreSQL database. Vercel and Render host the live apps.

## UML class diagram

The record API uses a controller module, a service class, and a repository interface. The diagram shows the methods relevant to that flow.

```mermaid
classDiagram
    direction TB

    class dataController {
        <<module>>
        +createRecord()
        +getRecords()
        +getRecordById()
        +updateRecord()
        +deleteRecord()
    }
    class RecordService {
        +save()
        +list()
        +find()
        +remove()
    }
    class RecordRepository {
        <<interface>>
        +hasTable()
        +list()
        +find()
        +remove()
        +withOwnedTable()
    }
    class TableSchema {
        -columns
        +validate()
        +uniqueColumns()
    }
    class PrismaRecordRepository
    class TableRecordWriter {
        <<interface>>
        +find()
        +reserve()
        +hasDuplicate()
        +update()
    }

    dataController ..> RecordService : calls
    RecordService --> RecordRepository : receives through constructor
    RecordService ..> TableSchema : validates record data
    RecordService ..> TableRecordWriter : uses during saves
    RecordRepository <|.. PrismaRecordRepository
    PrismaRecordRepository ..> TableRecordWriter : supplies transaction operations
```

`TableSchema` owns field validation and defaults. `RecordService` coordinates the operation. `PrismaRecordRepository` owns queries and transaction handling. The service receives its repository through an interface, which is the concrete example of dependency inversion. [Record service](../services/RecordService.ts) · [Prisma repository](../services/PrismaRecordRepository.ts)

## Crow’s-foot ER diagram

```mermaid
erDiagram
    User ||..o{ Database : owns
    User ||..o{ ApiKey : owns
    User ||..o{ Session : has
    Database ||..o{ Table : contains
    Table ||..o{ Record : contains
    ApiKey ||--o{ ApiKeyGrant : has
    Table ||--o{ ApiKeyGrant : receives

    User {
        Int id PK
        String email UK
        String name
        String password "hashed"
        DateTime createdAt
        DateTime updatedAt
    }
    Database {
        Int id PK
        Int userId FK
        String name
        String description "optional"
        DateTime createdAt
        DateTime updatedAt
    }
    Table {
        Int id PK
        Int databaseId FK
        String name
        Json columns
        DateTime createdAt
        DateTime updatedAt
    }
    Record {
        Int id PK
        Int tableId FK
        Json data
        DateTime createdAt
        DateTime updatedAt
    }
    ApiKey {
        Int id PK
        Int userId FK
        String keyDigest UK
        String keyPrefix
        String name
        DateTime lastUsedAt "optional"
        DateTime createdAt
    }
    ApiKeyGrant {
        Int apiKeyId PK, FK
        Int tableId PK, FK
        Boolean canWrite
    }
    Session {
        UUID id PK
        Int userId FK
        DateTime expiresAt
    }
    AuthRateLimit {
        String key PK
        Int attempts
        DateTime expiresAt
    }
```

- Each table belongs to one database, and each record belongs to one table. A parent can have zero or many children, shown by the circle and crow’s foot.
- `ApiKeyGrant` links a key to a table. The pair `(apiKeyId, tableId)` forms its primary key. `canWrite` distinguishes read-only and read-write access.
- Deleting a database cascades to its tables, records, and table grants. Revoking an API key deletes its grants. Rate-limit counters have no foreign keys. [Prisma schema](../schema.prisma)

## Request sequence

This example shows a successful create request and the points where it can be rejected.

```mermaid
---
config:
  sequence:
    actorMargin: 24
    diagramMarginX: 15
    messageMargin: 22
    mirrorActors: false
    width: 110
    wrap: true
---
sequenceDiagram
    participant Client
    participant Auth as Auth middleware
    participant Controller as Record controller
    participant Service as RecordService
    participant Repo as Record repository
    participant DB as PostgreSQL

    Client->>Auth: POST /api/data/:tableId/records
    Auth->>DB: Check session or API key grant
    DB-->>Auth: Credential lookup result
    alt Credential check fails
        Auth-->>Client: 401 or 403
    else Credential accepted
        Auth->>Controller: Pass authenticated user ID
        Controller->>Service: Save record for user and table
        Service->>Repo: Start write for owned table
        Repo->>DB: Begin transaction and lock table row
        DB-->>Repo: Column definitions if owned
        alt Table is visible
            Repo->>Service: Supply schema and transaction
            Service->>Repo: Reserve a record ID
            Repo->>DB: Insert provisional row
            Service->>Service: Validate JSON and apply defaults
            opt Field has a uniqueness rule and a value
                Service->>Repo: Check for a duplicate value
                Repo->>DB: Look up value in this table
            end
            alt Record is valid
                Service->>Repo: Store validated JSON
                Repo->>DB: Update row and commit
                Repo-->>Service: Saved record
                Service-->>Controller: Saved record
                Controller-->>Client: 201 Created
            else Validation or uniqueness check fails
                Repo->>DB: Roll back provisional write
                Service-->>Controller: Validation or conflict error
                Controller-->>Client: 400 or 409
            end
        else Table is missing or outside the user’s account
            Repo-->>Service: No owned table found
            Service-->>Controller: Table or record not found
            Controller-->>Client: 404 Not Found
        end
    end
```

Invalid credentials return `401`. A valid key without write access to the table returns `403`. The service checks route IDs before starting the write. For API key requests, middleware also checks the table ID before looking up the grant. A `PUT` loads the existing record in the same table instead of reserving an ID, and a successful update returns `200`.

## Activity diagram

The same save flow from the perspective of decisions and outcomes.

```mermaid
---
config:
  flowchart:
    nodeSpacing: 24
    rankSpacing: 24
---
flowchart TD
    Start([Create or update record]) --> Authorize["Check browser session or API key"]
    Authorize --> Accepted{"Credential accepted?"}
    Accepted -->|"No"| AuthError(["Return authentication or access error"])
    Accepted -->|"Yes"| IDs{"Route IDs valid?"}
    IDs -->|"No"| BadIDs(["400 Invalid ID"])
    IDs -->|"Yes"| Table{"Owned table available to lock?"}
    Table -->|"No"| MissingTable(["404 Table or record not found"])
    Table -->|"Yes"| Update{"Update request?"}
    Update -->|"No"| Reserve["Reserve a record ID"]
    Update -->|"Yes"| Existing{"Record exists in this table?"}
    Existing -->|"No"| MissingRecord(["404 Table or record not found"])
    Existing -->|"Yes"| Validate{"Valid fields and defaults?"}
    Reserve --> Validate
    Validate -->|"No"| Invalid(["Roll back and return 400"])
    Validate -->|"Yes"| Unique{"Duplicate unique value?"}
    Unique -->|"Yes"| Conflict(["Roll back and return 409"])
    Unique -->|"No"| Save["Save validated JSON and commit"]
    Save --> Done(["201 Created or 200 Updated"])
```

The PostgreSQL row lock serializes create and update operations for the same QuickDB table so concurrent saves cannot both pass a JSON field’s uniqueness check.
