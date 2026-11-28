# Support Desk

A small ticket system. Users create tickets in an **Angular** app; a **Java (Spring Boot)** API
decides each ticket's priority and controls its status through a middleware pipeline.

```
Angular  --HTTP/JSON-->  Servlet filters  -->  Controller  -->  Processing pipeline  -->  Service  -->  H2 database
                         (middleware)                           (normalize, classify,
                                                                 status workflow)
```

## Middleware

| Layer | Class | What it does |
|---|---|---|
| Filter | `CorsMiddleware` | Allows the Angular origin, answers preflight requests |
| Filter | `RequestLoggingFilter` | Adds a correlation id to every request and logs method, path, status, duration |
| Filter | `ApiKeyFilter` | Rejects `/api` calls without a valid `X-API-Key` (401) |
| Filter | `RateLimitFilter` | Limits ticket creation per client (429 + `Retry-After`) |
| Advice | `GlobalExceptionHandler` | Gives every error the same JSON shape |
| Pipeline | `TicketNormalizer` | Cleans user input |
| Pipeline | `PriorityClassifier` | Sets the priority from keywords (low, medium, high, critical) |
| Pipeline | `StatusWorkflow` | Allows only valid status changes (409 otherwise) |

New pipeline steps are added by creating a `@Component` that implements `TicketProcessor`.

### Status workflow

```
NEW -> IN_PROGRESS -> RESOLVED -> CLOSED
 |         ^  |           |
 |         |__|___________|   (reopen)
 +-> CLOSED
```

## API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/tickets` | Create a ticket (priority and status are set by the API) |
| GET | `/api/tickets?status=&priority=` | List tickets, newest first |
| GET | `/api/tickets/{id}` | Ticket, history and allowed next statuses |
| PATCH | `/api/tickets/{id}/status` | Change status, body `{"status":"IN_PROGRESS"}` |

All calls need the header `X-API-Key: dev-secret-key` (change it in `application.properties`).

## Run it

Requirements: JDK 21, Maven, Node.js LTS, Angular CLI.

```bash
# terminal 1: API on http://localhost:8080
cd backend
mvn spring-boot:run

# terminal 2: UI on http://localhost:4200
cd frontend
npm install
ng serve
```

Three sample tickets are created at startup (set `app.seed-demo-data=false` to disable).

## Try the middleware

```bash
# 401: no API key
curl -i http://localhost:8080/api/tickets

# priority is classified automatically (expect CRITICAL)
curl -i -X POST http://localhost:8080/api/tickets \
  -H "X-API-Key: dev-secret-key" -H "Content-Type: application/json" \
  -d '{"title":"Possible data breach","description":"We found unknown logins on the admin account.","requesterName":"Sam","requesterEmail":"sam@example.com"}'

# 409: NEW cannot jump to RESOLVED
curl -i -X PATCH http://localhost:8080/api/tickets/1/status \
  -H "X-API-Key: dev-secret-key" -H "Content-Type: application/json" \
  -d '{"status":"RESOLVED"}'
```

Send more than 10 ticket creations within a minute to see the 429 from the rate limiter.

## Notes

- The API key is a learning-level gate. A browser app cannot keep a secret, so a real system would use login and JWT.
- The database is in memory, so data resets on restart. Swap H2 for PostgreSQL by changing the datasource properties and the driver dependency.
- The rate limiter keeps counters in memory and per server instance.

## Ideas for next steps

- Publish `ticket.created` to RabbitMQ and run the pipeline in a consumer
- JWT login with agent and customer roles
- Comments on tickets, and assignment to an agent
- Docker Compose with PostgreSQL
