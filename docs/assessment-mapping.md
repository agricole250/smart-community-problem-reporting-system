# Practical Assessment Evidence Map

| Official task | Marks | SCRS evidence |
|---|---:|---|
| Task 1 – Problem identification and requirements analysis | 4 | [README: problem, objectives, and users](../README.md#problem-objectives-and-users) |
| Task 2 – Database design and implementation | 7 | [ERD](erd.md), Prisma schema mapped to PostgreSQL/Neon, relational constraints, and the preserved database |
| Task 3 – API design and development | 12 | Express 5 application structure, versioned routes, CRUD controllers, Zod request validation, consistent JSON resources, and report workflow service |
| Task 4 – API security implementation | 7 | Hashed bearer tokens, role checks, report ownership/department authorization, active-account checks, password hashing, throttling, validation, private image storage, and environment configuration |
| Task 5 – API documentation | 5 | [OpenAPI specification](openapi.yaml), [Postman collection](postman_collection.json), and endpoint guide in the README |
| Task 7 – API deployment | 5 | [Free-platform evaluation and deployment procedure](deployment.md); deployment is complete only after the account is configured and the live health endpoint is tested |
| Task 8 – Project presentation and demonstration | 10 | [Presentation flow and technical Q&A](presentation.md) |

## Demonstration evidence checklist

- [ ] Show the problem and the intended roles.
- [ ] Show the ERD and explain category-to-department routing.
- [ ] Register/login and use a bearer token.
- [ ] Demonstrate a citizen report, its assigned department, and report privacy.
- [ ] Demonstrate staff review, progress, resolution, and status-history entries.
- [ ] Show a citizen tracking the report and requesting a reopen.
- [ ] Demonstrate administrator dashboard and a forbidden request from an unauthorized role.
- [ ] Show the OpenAPI/Postman documentation and summarize the automated test results.
- [ ] For deployment marks, demonstrate the actual public API URL and a successful health/API call. Do not claim a live deployment before verifying it.

The assessment sheet omits a Task 6 heading; this evidence map preserves the numbering printed in the supplied assessment.
