# CardSchool IL — documentation index

Start here. Read only documents relevant to the approved task.

## Source of truth
- [AGENTS.md](../AGENTS.md) governs development and verification.
- Current domain specs state approved behavior. Latest explicit owner requirements override older text; code and tests establish implemented behavior, not permission to invent new requirements.
- Resolve disagreements within the approved scope. Replace superseded requirements in place rather than appending contradictory rules. Do not restore retired features or implement roadmap ideas without approval.
- Historical decisions and plans are not mandatory reading; consult original wording when a legacy requirement matters.

| Product topic | Current sources |
| --- | --- |
| Product and management | [Overview](product/overview.md), [management UI](product/management-ui.md) |
| Tournaments | [Tournament rules](product/tournaments.md), [club operations](product/qr-registration.md), [inter-team meetings](INTER_TEAM_MEETINGS.md), [timers and projection](ROUND_TIMERS.md) |
| Registration | [Google Sheets, QR, SES, SMS, WhatsApp](product/registration-integrations.md) |
| Identity and teams | [Players](product/players.md), [teams](product/teams.md), [badges](product/badges-seasons.md) |
| Scoring | [Rankings](product/rankings.md), [historical baseline](HISTORICAL_RANKINGS_IMPORT.md) |
| Public site and CMS | [Event hub](product/event-hub-rollout.md), [news/events](product/news-events.md), [navigation/CMS](product/navigation-content.md), [content details](product/content-events-refresh-20261125.md), [homepage](product/homepage.md), [SEO](product/seo-phase-one.md), [Public-content analytics](product/analytics.md) |

## Engineering
- [Frontend](architecture/frontend-standards.md), [architecture and Swiss invariants](architecture/stage-a.md) (legacy filename).
- [Permissions](architecture/permissions.md), [Content API](architecture/content-api.md), [security](architecture/security.md), [S3/media](architecture/media-upload.md).
- [Testing and CI](TESTING.md).

## Planning and history
- [Version tracker](version.md): released/pending batches only.
- [Roadmap](ROADMAP.md): deferred work, not permission to implement.
- [Historical decisions](decisions.md), [archived Stage A plan](exec-plans/active/stage-a.md): reference only.
- [Pinned pre-consolidation snapshot](https://github.com/ZakTreister/Pokemon-Israel/tree/7f183f637fc94683157746d5b23ece513559587d/docs) preserves all original details and release evidence.
