# Testing and CI

Every code change must follow the test/documentation impact review in [AGENTS.md](../AGENTS.md). Find affected server/UI checks, including old labels, routes, permissions, removed features and API contracts. Update superseded expectations; add focused regressions; never disable valid tests just to obtain green CI.

## Configured commands
CardSchool CI: `.github/workflows/qr-registration-checks.yml`, Node 22, npm ci, MongoDB 7 replica set.

| Check | Command |
| --- | --- |
| Server | `npm run test:stage-a` |
| UI | `npm run test:stage-a:ui` |
| Lint | `npm run lint` |
| Frontend types | `npx --no-install tsc --project tsconfig.app.json --noEmit` |
| Build | `npm run build` |

Legacy test names are not a standing Stage A development plan. The UI runner is `scripts/run-ui-verification.mjs`. Run the smallest relevant suite while iterating; inspect full CI on the exact latest commit. Tests must use isolated databases, never production. Local DB URI can be set with `STAGE_A_TEST_MONGO_URI`; transaction workflows require replica-set support.

Verify permissions on the server, scoring and concurrency at the lowest useful layer, user-visible behavior in UI suites. For visual changes verify actual browser desktop/mobile layout when available; build/component rendering is not a browser pass. Route changes need direct links, back/forward, authorization, SPA navigation and save/failure behavior. Live changes need reconnect, multiple staff, dirty drafts and server clocks as appropriate.

Report reviewed/added/updated checks, actual commands/results and documentation impact. If no test update is needed, explain why; report pending/skipped/unavailable checks as unverified.
