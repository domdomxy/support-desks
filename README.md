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
| Archive a ticket | Their own, from their side only | Any ticket, into the admins' archive |
| Delete a ticket | Their own, from their side only | No (403) |
| Act on a ticket its requester deleted | n/a (they can no longer open it) | No: read-only (409). It is in the admins' archive |
| Add, rename, delete categories | No (403) | Yes |
| Manage quick replies of a category | No (403) | Yes |
| Read and write messages on a ticket | Only on their own tickets | On any ticket |

The owner of a ticket and the author of a message always come from the login token, never from the request body.

### Forgot password

"Forgot password?" is a link on the login page only. It opens a page that asks for the account's e-mail and always answers
"check your email", whether or not the e-mail has an account, so it cannot be used to find out who is registered. A normal
user gets a link (`/reset-password?token=...`) that works once, expires after 30 minutes (`app.password-reset.expiry-minutes`)
and is replaced if they ask again. Only a SHA-256 hash of the token is stored. Admin accounts are left out: their password
comes from `application.properties`. Asking for links is rate limited like login.

Without a mail server the link is **printed in the backend log** (look for `Password reset link for ...`), which is enough to
try it on your own machine. To send real e-mails, set `spring.mail.host`, `.port`, `.username` and `.password` (see the
comments in `application.properties`, or use the environment variables `SPRING_MAIL_HOST` and so on) and `app.mail.from`.
A signed-in user can also change the password from the Account page (**Password** card), with the current password; that
also cancels any reset link still waiting in an inbox. Signing in with the new password works at once; sessions that were already open stay open until their token expires.

### Categories

Admins manage the list on the **Categories** page (add, rename, delete). Users pick one when they create a ticket and
everyone can filter the ticket list by category. A few common categories are created at startup. Deleting a category keeps
its tickets: they show as "Uncategorized". Names are unique, ignoring case.

### Quick replies

Each category has its own ready-to-send messages, in two lists: **support replies** (offered to the admin) and **user replies** (offered to the person who opened the ticket). Admins manage them from the **Categories** page: the **Quick replies** button of a category opens a page with the two lists, where they can add, edit and delete replies (up to 20 per list, names unique within a list). In a conversation, the lightning button lists the replies of the ticket's category first, then the general ones that depend on the ticket's status. Picking one only puts its text in the message box: nothing is sent until the person sends it, and they can change it first. A reply that ends with a colon leaves a space to type after it.

A requester's message is read for words that raise the ticket's priority, so the API refuses a *user* reply that contains such wording (for example "urgent" or "payment"). Support replies have no such limit. A few replies are created at startup for the default categories (only when there are none); a category added later starts with none, and deleting a category deletes its replies.

### Creating a ticket

Users create a ticket without leaving the ticket list: the **+ Create ticket** button opens a panel that slides in from
the right. It closes with Cancel, the ✕ button or Escape (a click on the dimmed page does not close it, so a half-written
ticket is not lost by accident). After creating, the panel closes, the list refreshes and a confirmation with a link to the
new ticket appears. There is no separate page for it.

### Archive and delete

On the ticket list, each row opens to show the ticket's description. A user can **archive** a ticket (it moves to the
*Archived* view and can be brought back) or **delete** it (after a confirmation). Both only change the user's own view:
admins still see the ticket, marked "Archived by requester" or "Deleted by requester", and the action is added to its history.

A ticket its requester **deleted** is different for the admins: it moves to the admins' archive by itself and becomes
**read-only**. Admins can open it and read its description, history and conversation, but cannot change its status or
priority, archive or unarchive it, or write in it (the API answers 409), and the automatic checks (escalation,
auto-resolve, auto-close) skip it. This also holds for tickets deleted before this rule existed.

Admins can **archive** any ticket too, from the same expanded row. The admins' archive is separate from the users':
archiving a ticket as an admin does not hide it from its owner, and the other way round. Admins cannot delete tickets,
and an admin's archiving shows only in the history that admins see.

### Search and pages

The ticket list has a search box (title, description, requester and category; `#12` finds ticket 12) that applies after
a short pause in typing, and shows 10, 25 or 50 tickets per page. Search and pages are done by the API, so a search covers
every page. On a ticket's own page, the search box marks the matches in its description and shows only the messages of the
conversation that contain the search. The Categories page has a search box too.
A deleted ticket can no longer be opened by its owner, and the owner is no longer notified about it.

### Messages

Each ticket has a conversation between its owner and the admin. A conversation can be open in the full
ticket page and in a chat window at the same time: both show one shared list (`ConversationService`), so a
message sent from one appears in the other at once, and there is a single poll for new messages (every 5 seconds).
An admin can keep several chat windows open side by side (as many as fit on the screen, at most four); a user has one.
The message box of a chat window stays pinned at the bottom, however long the conversation is. Messages are plain text (up to 2000 characters), and a closed ticket
no longer accepts new ones. Posting is limited to 30 messages per minute per user.
Passwords are stored as salted PBKDF2 hashes. Tokens are JWTs signed with HMAC-SHA256 and expire after 60 minutes.

### Attachments

A ticket and each message of its conversation can carry up to 5 files of 5 MB each, and **only images and videos are accepted**: JPEG, PNG, GIF, WebP, MP4, WebM and MOV. Anything else (PDF, Word or Excel files, archives, programs, scripts, SVG, audio...) is refused.

- The file picker of the Angular app shows only images and videos, and a file of another type is refused on the spot with a message that names it. This is a convenience: the API does not trust it.
- The API decides from the **content** of each file (its first bytes), not from its name or from the content type sent by the browser. A program renamed to `holiday.png` is refused, and so is a real picture named `photo.txt`. The type that is stored and served back is the detected one.
- A refused file answers **415** with a message that names the file. One refused file refuses the whole request: no message, and no ticket, is created.
- Who may open an attachment is decided by the ticket it belongs to (a user gets 404 for a ticket that is not theirs).
- The files sent **with the ticket** (attached when it was created) are shown on the ticket page, in the left column under the description, for the requester and the admins: pictures as previews (click to enlarge), videos in a player, each with its name, size and a Download button. `GET /api/tickets/{id}` lists them in `attachments` (without their content, which is fetched from the download endpoint). The section only appears when the ticket has such files; files sent later inside a message stay in the conversation. The message that carries the ticket's files is marked at creation; tickets created before that mark existed are recognised by their timing (the requester's first message, with no text, written within seconds of the ticket).
- Attachments added before this rule (any other type) stay readable, as downloads, but no new ones can be added.

### Notifications

The bell in the top bar shows what happened on tickets since you last looked. The Angular app asks for news every 5 seconds.

| Event | Who is notified |
|---|---|
| A user creates a ticket | Every admin |
| A user writes a message | Every admin who does not have that conversation open |
| An admin writes a message | The ticket's owner, if they do not have that conversation open |
| An admin changes the status | The ticket's owner |

Nobody is notified about their own actions, and everyone sees only their own notifications.

"Has the conversation open" means the person's page or chat window asked for that ticket's messages within the
last 12 seconds (`PresenceTracker`, in memory). Opening a conversation also marks its "new message" notifications as seen.

### Automated messages

The conversation of a ticket gets a message from the system itself at two moments:

| Moment | Message |
|---|---|
| The ticket is created | A confirmation that support received it and will reply |
| An admin closes the ticket | A note that it is closed, and that a new ticket can be created if needed |

They are stored like any other message (`automated: true`, author "Support desk") and shown as a centered notice in
both the ticket page and the chat window. They do not create notifications of their own: creating and closing a
ticket already notify the right people. Tickets created before this feature have no confirmation message.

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
| POST | `/api/auth/forgot-password` | Anyone | Ask for a reset link, body `{"email":"..."}`. Always 204 |
| POST | `/api/auth/reset-password` | Anyone | Choose a new password, body `{"token":"...","password":"..."}` (400 if the link is wrong, used or expired) |
| GET | `/api/auth/me` | Signed in | The current account |
| PATCH | `/api/auth/me/password` | User | Change the caller's password, body `{"currentPassword":"...","newPassword":"..."}` (403 if the current one is wrong) |
| GET | `/api/categories` | Signed in | The list of categories |
| POST | `/api/categories` | Admin | Add a category, body `{"name":"Hardware"}` (409 if the name exists) |
| PATCH | `/api/categories/{id}` | Admin | Rename a category, body `{"name":"..."}` |
| DELETE | `/api/categories/{id}` | Admin | Delete a category (its tickets become uncategorized) |
| POST | `/api/tickets` | User | Create a ticket with a title, description and `categoryId` (priority and status are set by the API) |
| GET | `/api/tickets?status=&priority=&categoryId=&archived=&q=&page=&size=` | Signed in | One page of tickets, newest first (own tickets, or all for admin): `{items, page, size, totalItems, totalPages}`. `archived=true` shows the caller's own archive, `q` searches, `page` starts at 0, `size` is at most 100 |
| PATCH | `/api/tickets/{id}/archive` | User (owner) or admin | Move the ticket to the caller's archive or back, body `{"archived":true}` |
| DELETE | `/api/tickets/{id}` | User (owner) | Delete the ticket from the owner's side (admins keep it, in their archive, read-only) |
| GET | `/api/tickets/{id}` | Signed in | Ticket, history, allowed next statuses and `attachments` (the files sent with the ticket, without their content) |
| PATCH | `/api/tickets/{id}/status` | Admin | Change status, body `{"status":"IN_PROGRESS"}` |
| GET | `/api/tickets/{id}/messages` | Owner or admin | The conversation on a ticket, oldest first |
| POST | `/api/tickets/{id}/messages` | Owner or admin | Add a message, body `{"body":"..."}` (409 if the ticket is closed) |
| POST | `/api/tickets/with-attachments` | User | Create a ticket from a multipart form (`title`, `description`, `categoryId`, `files`). Images and videos only (415 otherwise) |
| POST | `/api/tickets/{id}/messages/attachments` | Owner or admin | Add a message from a multipart form (`body`, `files`). Images and videos only (415 otherwise) |
| GET | `/api/tickets/{id}/attachments/{attachmentId}` | Owner or admin | The file of an attachment |
| GET | `/api/categories/{id}/quick-replies?audience=` | Signed in | The category's quick replies: a user gets the USER list; an admin gets both, or one with `audience=ADMIN` or `USER` |
| POST | `/api/categories/{id}/quick-replies` | Admin | Add a reply, body `{"audience":"ADMIN","label":"...","text":"..."}` (409 on a duplicate name or a full list, 400 if a USER reply would raise priority) |
| PATCH | `/api/categories/{id}/quick-replies/{replyId}` | Admin | Change a reply (same body as above) |
| DELETE | `/api/categories/{id}/quick-replies/{replyId}` | Admin | Delete a reply |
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

The admin account is created at startup if it does not exist. The two demo users with a few tickets are created once, on an empty database.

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
- The H2 database is stored in a file (`backend/data/`, not committed), so users and tickets survive a restart. To start again from nothing, stop the backend and delete that folder. If you change an entity in a way that cannot be applied to existing rows (for example a new required column), delete the folder too, or move to a real migration tool. Swap H2 for PostgreSQL by changing the datasource properties and the driver dependency.
- The rate limiter keeps counters in memory and per server instance.

## Ideas for next steps

- Publish `ticket.created` to RabbitMQ and run the pipeline in a consumer
- Spring Security instead of the hand-written filter, and refresh tokens
- Live messages with WebSocket or server-sent events instead of polling
- Unread markers and e-mail notifications for new messages
- More roles (agents) and assignment of tickets to an agent
- Docker Compose with PostgreSQL
