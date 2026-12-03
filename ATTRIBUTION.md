# Attribution and references

This file records sources and tool use for the OceanRecall submission.

## Own work

- The OceanRecall application code, tests, and documentation in this repository were written and refined for CIS045-3 by **Fathima Shamla Noufer**.
- The final video is recorded in my own voice. No AI-generated voice, avatar, or video is used.

## Generative AI

The assignment brief permits generative AI for code but not for video. Generative AI tooling was used during development for:

- debugging and explaining errors,
- reviewing and refining source structure,
- producing preparation notes such as `MAIN_POINTS.md` and `VIDEO_PLAN.md`,
- rehearsing how to explain the four themes.

I reviewed and accepted the final code. This file is the summary reference record for the whole project. A general AI-assistance comment is included at the top of `backend/index.ts` and `frontend/src/main.tsx`. If a specific copied or AI-assisted snippet is added later, a source comment must also be placed immediately above that block; source files retain concise `VIDEO T1` to `VIDEO T4` explanation cues, useful technical comments and required tool directives.

## Third-party software

- Runtime and development libraries are declared in `backend/package.json`, `frontend/package.json`, and their lockfiles. I did not copy application source code from another student or from an online project.
- Password hashing uses `bcryptjs`; JWT signing uses `jsonwebtoken`; the API uses `express`, `cookie-parser`, and `better-sqlite3`; the frontend uses `react`, `react-router-dom`, and `vite`. Exact versions are in the lockfiles.

## External API

- Marc Conrad's Fish Game API: https://marcconrad.com/uob/fish/doc.php
- Used through `backend/FishPuzzleProvider.ts` over HTTPS with `out=json&base64=yes`.
- The browser does not call this API directly; the backend validates the JSON and keeps the answer counts server-side.

## Before submission

Check that every AI-assisted or copied code snippet has a comment above it, or is covered by this file. If you add a new snippet from ChatGPT, a website, or another person, add a comment like:

```ts
// AI-assisted / source: ChatGPT, 29 Nov 2026. Reviewed and integrated by Fathima Shamla Noufer.
```
