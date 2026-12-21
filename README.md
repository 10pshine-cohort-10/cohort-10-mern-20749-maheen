# cohort-10-mern-20749-maheen
Cohort 10 — MERN (NodeJS+ReactJS) assignment for Maheen Fatima

## Backend

### 1. Database (MySQL 8)

Log in to MySQL as root (MySQL Workbench or the mysql CLI) and create the database and an app user:

```sql
CREATE DATABASE IF NOT EXISTS notes_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'notes_user'@'localhost' IDENTIFIED BY 'your-password';
GRANT ALL PRIVILEGES ON notes_app.* TO 'notes_user'@'localhost';
```

### 2. Run the server

    cd backend
    npm install
    cp .env.example .env      # then fill in DB_PASSWORD and JWT_SECRET
    npm run db:init           # creates the users and notes tables
    npm run dev

Health check: GET http://localhost:5000/api/health (also reports if the database is reachable)

### Auth API

Login state is kept in an httpOnly `token` cookie (JWT, valid for 1 day).

| Method | Route | Body | Notes |
|---|---|---|---|
| POST | /api/auth/signup | `{ name, email, password }` | password: 8+ characters. Logs the user in |
| POST | /api/auth/login | `{ email, password }` | Rate limited to 10 tries / 15 min |
| POST | /api/auth/logout | | Clears the cookie |
| GET | /api/auth/me | | Needs login, returns the current user |
| PATCH | /api/auth/me | `{ name }` | Needs login, changes the name |
| POST | /api/auth/change-password | `{ currentPassword, newPassword }` | Needs login. Logs out every other session and gives this browser a new login |
| POST | /api/auth/forgot-password | `{ email }` | Emails a reset link (valid 30 min, one use). Same reply whether or not the email exists |
| POST | /api/auth/reset-password | `{ token, password }` | Sets the new password and logs out every existing session |

### Password reset emails

Without `SMTP_HOST` in `.env` (and `NODE_ENV=development`) the reset email is printed in the
server terminal so you can copy the link. To send real emails, fill in the `SMTP_*` values
(for Gmail: `smtp.gmail.com`, port `587`, your address and an App Password).

### Notes API

All routes need you to be logged in. You only ever see and change your own notes;
someone else's note id returns 404, the same as a note that doesn't exist.

| Method | Route | Body | Notes |
|---|---|---|---|
| GET | /api/notes | | Sorted by `updated_at` (latest first), then by id (higher first) for notes updated in the same second. Optional query: `search` (title and content), `page` (default 1), `limit` (default 20, max 100), e.g. `/api/notes?search=shop&page=1&limit=20` |
| GET | /api/notes/:id | | One note |
| POST | /api/notes | `{ title, content }` | `content` is html from the editor, unsafe tags/attributes are removed |
| PUT | /api/notes/:id | `{ title, content, version? }` | Replaces title and content. With `version` (from the note you started editing), it returns 409 if the note was saved somewhere else since then |
| PATCH | /api/notes/:id/star | `{ starred }` | Stars or unstars a note. Keeps its version and edited time |
| DELETE | /api/notes/:id | | 204 on success |

Every note has a `version` that goes up on each save. The app sends it, so two tabs can't
overwrite each other without the user choosing to. The app also sends `X-User-Id` with the id of
the account it shows; if the login cookie belongs to someone else (another tab logged in as a
different user), the request is refused with 409. Notes routes allow 300 requests a minute.

Changing the password raises the user's `token_version`, so every older login stops working,
even one made in the same second.

### Live updates (Socket.IO)

The server also runs Socket.IO on the same port. A connection needs the same login cookie as the
api, and joins a room for that user only. After a note is created, saved or deleted, the server
sends `note:saved` (`{ note }`) or `note:deleted` (`{ id }`) to the user's other tabs. The tab that
made the change sends its connection id in `X-Socket-Id`, so it isn't told about its own change.

### Tests

Mocha and Chai, with Supertest for the API routes and Sinon for the fakes. The database and the
email server are faked, so you don't need MySQL or a `.env` file to run them.

    cd backend
    npm test
    npm run test:coverage     # also writes coverage/lcov.info

There is also a small set that runs the notes API against the real MySQL database from `.env`
(run `npm run db:init` first). It creates its own two users and deletes them at the end.

    npm run test:integration

## Frontend

React + TypeScript, built with Vite. In development, requests to `/api` are forwarded to the
backend on port 5000, so start the backend first.

    cd frontend
    npm install
    npm run dev               # http://localhost:5173

Other scripts: `npm run typecheck`, `npm run lint`, `npm run build`.

What the app does:

- sign up, log in, forgot and reset password
- a notes list with search, newest edit first
- a rich text editor (bold, italic, underline, headings, lists, quotes, code, links)
  built on the browser's own editing, so there is no editor library to install
- notes save on their own while you type. if saving fails, the text stays and you can retry
- on phones the list and the open note are separate screens
- live updates with Socket.IO: a note changed, added or deleted in one tab or device shows up in
  your other open tabs straight away. if you have unsaved edits there, the editor asks which text to keep
- notes show as clear round tiles. star one and it gets a color (lilac, lime or black).
  opening a note grows its tile into a popup, close it with the x or Esc
- the sidebar can be hidden on bigger screens
- export a note as Markdown or plain text, or print it / save it as a pdf (the download
  button above the note). the profile page can download every note as one Markdown file
- a profile page (click your name in the sidebar) to change your name or password.
  changing the password logs you out on other devices, but not in this browser

    src/
      api/          requests to the backend
      context/      who is logged in, shared with the whole app
      hooks/        useAuth
      components/   reusable pieces (text field, button, layout)
      pages/        one file per screen
      styles/       colors, font and base styles
      utils/        form checks, note text helpers and the autosave
      test/         helpers used only by the tests

### Frontend tests

Jest with React Testing Library. Tests sit next to the file they test, as `*.test.ts(x)`,
and run in jsdom, so no browser or backend is needed.

    npm test
    npm run test:coverage     # also writes coverage/lcov.info

## Code quality (SonarCloud)

The repo is checked by SonarCloud, the online version of SonarQube:
https://sonarcloud.io/project/overview?id=maheheen_cohort-10-mern-20749-maheen

It looks for bugs, security problems, code smells and copied code in `backend/src` and
`frontend/src`, and the quality gate has to pass. The settings are in `sonar-project.properties`.
Test files are counted as tests, not as app code.

Coverage is written to `backend/coverage/lcov.info` and `frontend/coverage/lcov.info` by
`npm run test:coverage` in each folder, and the properties file points SonarCloud at both.
