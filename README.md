# Ocean Recall

An underwater memory adventure across five ocean regions. Observe each puzzle, recall fish and treasure chest counts, collect memory gems, and restore the ocean.

## Features

- Five progressively challenging levels with observation timers and oxygen deadlines.
- Explorer accounts, saved progress, leaderboards, and expedition history.
- Story dialogue, character artwork, ocean soundscapes, and an administrator dashboard.
- Server-side scoring and puzzle validation using the Fish Game API.

## Run locally

Requires Node.js 22.22.2 or newer in the Node.js 22 release line (or a supported newer release).

1. Install dependencies: `npm ci`.
2. Copy `.env.example` to `.env` and set your security secrets and initial administrator credentials.
3. Start the application: `npm run dev`.
4. Open http://localhost:3000.

The server creates the SQLite database in `data/` on first startup. Puzzle fetching requires internet access.

## Checks

- `npm run lint` checks TypeScript.
- `npm test` runs automated tests.
- `npm run build` builds the frontend into `dist/`.

## Production

Run `npm run build`, then set `NODE_ENV=production` and run `npm start`. Keep the server running to provide authentication, puzzles, scoring, and persistence. Configure `JWT_SECRET`, `CSRF_SECRET`, and administrator credentials before deployment.

## Project structure

- `src/`: game screens, components, story, audio, and client state.
- `server/`: authentication, API routes, game rules, and SQLite storage.
- `public/assets/ocean/`: game artwork and reference documents.
- `tests/`: API, scoring, state, and dialogue tests.

## Accounts and backups

Accounts and game progress are stored in `data/ocean_recall.db`, not in the application source. This ZIP includes a snapshot of the database at packaging time. Extract the complete project, including `data/`, to retain that snapshot. Accounts created after packaging require a new database backup.

For a manual backup, stop the server before copying the entire `data/` folder. Do not overwrite a newer database with an older copy. Each extracted project uses its own local database unless `DATABASE_PATH` points to a shared database location.
"# ocean-recall" 
