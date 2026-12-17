# SCRS Entity Relationship Diagram

```mermaid
erDiagram
    ROLES ||--o{ USERS : grants
    DEPARTMENTS o|--o{ USERS : employs
    DEPARTMENTS ||--o{ CATEGORIES : handles
    USERS ||--o{ REPORTS : submits
    CATEGORIES ||--o{ REPORTS : classifies
    REPORTS ||--o{ REPORT_ASSIGNMENTS : has
    DEPARTMENTS ||--o{ REPORT_ASSIGNMENTS : receives
    USERS o|--o{ REPORT_ASSIGNMENTS : assigned_to
    USERS ||--o{ REPORT_ASSIGNMENTS : assigned_by
    REPORTS ||--o{ REPORT_IMAGES : contains
    USERS ||--o{ REPORT_IMAGES : uploads
    REPORTS ||--o{ STATUS_HISTORIES : records
    USERS ||--o{ STATUS_HISTORIES : changes
    USERS ||--o{ USER_NOTIFICATIONS : receives
    REPORTS o|--o{ USER_NOTIFICATIONS : relates_to
    USERS ||--o{ PERSONAL_ACCESS_TOKENS : authenticates

    ROLES {
        bigint id PK
        string slug UK
        string name
        text description
    }
    DEPARTMENTS {
        bigint id PK
        string name UK
        text description
        string email
        string phone
        boolean is_active
    }
    USERS {
        bigint id PK
        string full_name
        string email UK
        string phone
        string password
        bigint role_id FK
        bigint department_id FK
        boolean is_active
    }
    CATEGORIES {
        bigint id PK
        string name UK
        text description
        bigint department_id FK
        boolean is_active
    }
    REPORTS {
        bigint id PK
        string report_code UK
        bigint citizen_id FK
        bigint category_id FK
        string title
        text description
        string location
        string district
        decimal latitude
        decimal longitude
        string status
        string priority
        timestamp deleted_at
    }
    REPORT_ASSIGNMENTS {
        bigint id PK
        bigint report_id FK
        bigint department_id FK
        bigint assigned_to FK
        bigint assigned_by FK
        timestamp assigned_at
        string assignment_status
    }
    REPORT_IMAGES {
        bigint id PK
        bigint report_id FK
        bigint uploaded_by FK
        string image_path
        string original_name
        string mime_type
        integer file_size
    }
    STATUS_HISTORIES {
        bigint id PK
        bigint report_id FK
        string previous_status
        string new_status
        bigint changed_by FK
        text remarks
        timestamp changed_at
    }
    USER_NOTIFICATIONS {
        bigint id PK
        bigint user_id FK
        bigint report_id FK
        string type
        string message
        timestamp read_at
    }
    PERSONAL_ACCESS_TOKENS {
        bigint id PK
        string tokenable_type
        bigint tokenable_id
        string name
        string token UK
        timestamp expires_at
    }
```

## Relationship and integrity rules

- Each user has one role; department membership is optional except for department managers and staff.
- A department owns many categories; a category must reference a responsible department.
- A report belongs to one citizen and one category. The category's department is used for automatic initial assignment.
- Assignment rows are history: the current assignment has `assignment_status = active`; earlier assignments are marked `transferred`.
- Report images and status-history records belong to one report and one actor/uploader. Image file paths are private storage paths, not public URLs.
- Notifications belong to a user and may reference a report. A recipient can only read or mark their own notifications as read.
- Reports are archived with `deleted_at`; delete does not erase the audit trail or physical database row.
- `personal_access_tokens` is the existing token table retained for compatibility with the preserved database. `tokenable_type` and `tokenable_id` identify the user.
- The Prisma schema maps the existing foreign keys and unique constraints. Workflow transitions and assignments are enforced transactionally in the API.

## Existing database schema

Prisma models in `prisma/schema.prisma` describe the existing Neon schema. The API does not include a migration or seed operation; do not reset or push schema changes to the populated database without separate approval.
