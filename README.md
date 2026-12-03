# Ocean Recall

A five region underwater memory adventure with saved accounts, gems, scores, leaderboards, and administrator controls.

## Run from Command Prompt

Extract the ZIP, open Command Prompt in the `OceanRecall` folder, then run:

```cmd
npm ci
npm run dev
```

On first setup, the root `npm ci` installs the backend and frontend dependencies automatically. Run it with the app stopped. Afterwards use only `npm run dev`.

Open http://localhost:3000. The frontend runs on port 3000 and forwards `/api` requests to the backend on port 3001. Keep the terminal open; Ctrl+C stops both. Use a supported Node release such as Node 22.22.2 or later within the Node 22 line. New Fish API puzzles require internet access.

## Two application folders

- `frontend/src/`: screens, components, browser API client, state, audio, story, and styles.
- `frontend/public/`: artwork used in the game.
- `frontend/tests/`: dialogue and reducer tests.
- `frontend/package.json`, lockfile, and configuration: frontend dependencies and tooling.
- `backend/`: Express API modules, authentication, rules, scoring, events, and SQLite store.
- `backend/data/ocean_recall.db`: saved accounts, progress, and scores.
- `backend/tests/`: API and server unit tests.
- `backend/scripts/run.mjs`: combined launcher for the two independent processes.
- `backend/exports/`: previous ZIPs and backups, kept locally and omitted from the clean sharing ZIP.

The root contains this README, a small package/lockfile to coordinate commands, and `ATTRIBUTION.md`, which records sources and AI use. Preparation notes and recording material are kept outside this clean source ZIP. Installed dependencies live inside the frontend and backend folders. Frontend source communicates through HTTP contracts rather than importing backend modules.

## Run each side separately

Use separate terminals, both starting in this project root:

```cmd
npm run dev:backend
```

```cmd
npm run dev:frontend
```

Alternatively run `npm ci` and `npm run dev` inside each application folder. Do not start another combined instance at the same time.

## Checks and built demonstration

```cmd
npm test
npm run lint
npm run build
npm start
```

The test command runs 13 backend tests and 7 frontend tests, for 20 total. TypeScript checking is separate. Build generates `frontend/dist/`; start serves the built frontend with Vite preview and starts the API for local demonstration. Vite preview is not a public production hosting server.

## Configuration and saved data

Optional environment settings belong in `backend/.env` and `frontend/.env`; copy each side's `.env.example`. The combined launcher shares backend environment settings with its children. With independent terminals, configure `API_PROXY_TARGET` in the frontend if changing the API port.

The backend resolves its default SQLite path relative to its own folder, so launching from either the root or backend folder uses the same saved database. A relative `DATABASE_PATH` is also resolved from the backend folder. Configure security secrets and initial admin credentials before any public deployment.

The clean ZIP includes a consistent snapshot of `backend/data/ocean_recall.db`. It contains current accounts/progress, not live synchronization with other copies. Accounts created after packaging need a fresh backup. Stop the app before manually copying the whole database folder; do not delete WAL files while it is running.

## External integration

Puzzles use Marc Conrad's Fish Game API at https://marcconrad.com/uob/fish/doc.php. Both packages and their lockfiles list required libraries and exact resolved versions.
