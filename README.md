# Support Desk

A small ticket system. People sign in to an **Angular** app. Users create tickets and see their own;
an admin sees every ticket and moves them through the workflow. A **Java (Spring Boot)** API
authenticates every request, decides each ticket's priority and controls its status through a middleware pipeline.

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
| Filter | `AuthenticationFilter` | Requires a valid JWT (`Authorization: Bearer ...`) on every `/api` call except login and register (401) |
| Filter | `RateLimitFilter` | Limits ticket creation, login and register attempts (429 + `Retry-After`) |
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

## Accounts and access

| | Normal user | Admin |
|---|---|---|
| Create account | Yes, on the register page | No. Created at startup from `application.properties` |
| Create tickets | Yes | No |
| List tickets | Only their own | All tickets, from all users |
| Open a ticket | Only their own (others return 404) | Any ticket |
| Change status | No (403) | Yes |
| Read and write messages on a ticket | Only on their own tickets | On any ticket |

The owner of a ticket and the author of a message always come from the login token, never from the request body.

### Messages

Each ticket has a conversation between its owner and the admin. The ticket page asks for new messages
every 5 seconds while it is open. Messages are plain text (up to 2000 characters), and a closed ticket
no longer accepts new ones. Posting is limited to 30 messages per minute per user.
Passwords are stored as salted PBKDF2 hashes. Tokens are JWTs signed with HMAC-SHA256 and expire after 60 minutes.

### Notifications

The bell in the top bar shows what happened on tickets since you last looked. The Angular app asks for news every 10 seconds.

| Event | Who is notified |
|---|---|
| A user creates a ticket | Every admin |
| A user writes a message | Every admin |
| An admin writes a message | The ticket's owner |
| An admin changes the status | The ticket's owner |

Nobody is notified about their own actions, and everyone sees only their own notifications.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@supportdesk.local` | `Admin12345!` |
| User | `amira@example.com` | `Password123!` |
| User | `youssef@example.com` | `Password123!` |

These are development values. Before any real use, set the environment variables
`APP_ADMIN_PASSWORD` and `APP_SECURITY_JWT_SECRET` (at least 32 characters), and set `app.seed-demo-data=false`.

## API

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Anyone | Create a user account, returns a token |
| POST | `/api/auth/login` | Anyone | Sign in, returns a token |
| GET | `/api/auth/me` | Signed in | The current account |
| POST | `/api/tickets` | User | Create a ticket with a title, description and category (priority and status are set by the API) |
| GET | `/api/tickets?status=&priority=&category=` | Signed in | List tickets, newest first (own tickets, or all for admin) |
| GET | `/api/tickets/{id}` | Signed in | Ticket, history and allowed next statuses |
| PATCH | `/api/tickets/{id}/status` | Admin | Change status, body `{"status":"IN_PROGRESS"}` |
| GET | `/api/tickets/{id}/messages` | Owner or admin | The conversation on a ticket, oldest first |
| POST | `/api/tickets/{id}/messages` | Owner or admin | Add a message, body `{"body":"..."}` (409 if the ticket is closed) |
| GET | `/api/notifications` | Signed in | The latest 50 notifications of the caller and how many are unseen |
| PATCH | `/api/notifications/{id}/seen` | Signed in | Mark one of the caller's notifications as seen (404 for anyone else's) |
| POST | `/api/notifications/seen-all` | Signed in | Mark all of the caller's notifications as seen |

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

The admin account and two demo users with a few tickets are created at startup.

## Try the middleware

```bash
# 401: no token
curl -i http://localhost:8080/api/tickets

# sign in as a user and keep the token (PowerShell: use Invoke-RestMethod instead)
curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"amira@example.com","password":"Password123!"}'

# use it: Amira sees only her own tickets
curl -i http://localhost:8080/api/tickets -H "Authorization: Bearer <token>"

# 403: a user cannot change a status
curl -i -X PATCH http://localhost:8080/api/tickets/1/status \
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"status":"IN_PROGRESS"}'
```

Sign in as the admin in the browser to see all tickets and change their status.
A NEW ticket cannot jump to RESOLVED (409). More than 10 logins or ticket creations in a minute return 429.

## Notes

- The JWT code is hand-written to keep the project dependency-free and the middleware visible. A production system would use Spring Security.
- The token is kept in `localStorage`, so it survives a refresh but could be read by injected script. Keep the app free of XSS.
- The database is in memory, so data resets on restart. Swap H2 for PostgreSQL by changing the datasource properties and the driver dependency.
- The rate limiter keeps counters in memory and per server instance.

## Ideas for next steps

- Publish `ticket.created` to RabbitMQ and run the pipeline in a consumer
- Spring Security instead of the hand-written filter, and refresh tokens
- Live messages with WebSocket or server-sent events instead of polling
- Unread markers and e-mail notifications for new messages
- More roles (agents) and assignment of tickets to an agent
- Docker Compose with PostgreSQL
