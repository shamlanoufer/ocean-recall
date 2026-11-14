# Ocean Recall

An underwater memory adventure with five regions, saved player progress, memory gems, leaderboards, and an administrator dashboard.

## Start the game

From this folder in Command Prompt:

```cmd
npm ci
npm run dev
```

Open http://localhost:3000. Keep the terminal open. Press Ctrl+C to stop both servers. Run `npm ci` only for the first setup or after dependency changes, with the app stopped.

Use Node.js 22.22.2 or newer in the Node.js 22 release line, or a supported newer release. Internet access is required for the Fish Game API and hosted fonts.

## Frontend and backend separation

- `frontend/src/`: React screens, user interaction, audio, story, and frontend API client.
- `frontend/public/`: artwork used by the game.
- `frontend/vite.config.ts`: frontend server and API proxy settings.
- `backend/`: Express API, authentication, game rules, scoring, puzzle provider, events, and SQLite access.
- `backend/index.ts`: standalone backend entry point. It does not import React or Vite.
- `data/ocean_recall.db`: accounts, password hashes, attempts, scores, and gems.
- `scripts/run.mjs`: launches the two independent servers together.
- `tests/`: automated regression checks, retained as verification evidence.

The frontend runs on port 3000. The backend runs on port 3001. The frontend sends `/api` requests through its proxy to the backend. Cookies therefore remain on the browser's frontend origin. Frontend source does not import backend modules; communication uses HTTP and JSON. Both sides share one root dependency installation for convenient setup.

To run them separately, open two terminals in this root folder:

```cmd
npm run dev:backend
```

```cmd
npm run dev:frontend
```

This separation illustrates low coupling through the API contract. Backend services also depend on replaceable database and puzzle-provider interfaces, allowing tests to substitute an isolated database and puzzle source.

## Configuration

Optional: copy `.env.example` to `.env` in this root folder. Configure security secrets and initial administrator credentials before deployment. `PORT` controls the backend port; `FRONTEND_PORT` controls the frontend port. `API_PROXY_TARGET` optionally selects a backend on another host. The default database path is `./data/ocean_recall.db`; run commands from this root folder.

## Checks and built version

```cmd
npm run lint
npm test
npm run build
npm start
```

`npm run build` creates `frontend/dist/`. `npm start` starts the backend and serves the built frontend with Vite preview for local demonstration. Vite preview is not intended as a public production server. For public hosting, deploy the frontend build to a static web server that proxies `/api` to the backend, enable HTTPS, and configure production secrets.

## Saved accounts and backups

Accounts and progress live in the SQLite database, not in source files. The packaged ZIP includes a consistent database snapshot. Accounts created after packaging require a fresh backup.

Stop the app before manually copying the whole `data/` folder. Do not delete the `.db-wal` or `.db-shm` files while the app is running. Restore only with the app stopped, and keep a copy of newer data before replacing it.

## External services and libraries

Puzzles come from Marc Conrad's Fish Game API: https://marcconrad.com/uob/fish/doc.php. Runtime and development libraries are listed in `package.json` and locked in `package-lock.json`.
