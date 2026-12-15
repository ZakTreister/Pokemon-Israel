# Frontend engineering standards

React/TypeScript/Vite/React Router/Redux Toolkit/Tailwind. [Previous standards and extraction maps](https://github.com/ZakTreister/Pokemon-Israel/blob/7f183f637fc94683157746d5b23ece513559587d/docs/architecture/frontend-standards.md) are historical reference, not a refactor queue.

## Architecture and reuse
- Generic primitives in `src/components/ui/`, domain components/hooks/services/utils in `src/features/<domain>/`; pages orchestrate routes/data/actions. Existing folders remain valid. Search for reuse first. Extract repeated patterns and independently testable logic, not arbitrary line counts. Avoid universal components with unrelated props.
- Keep domain calculations, permissions, transformations and transitions out of JSX. Focused hooks for meaningful shared lifecycles, not useState aliases.
- Local UI state stays local; Redux for shared state; server owns canonical tournament data. Avoid duplicate authoritative state. Typed DTOs and shared service/request-error normalization; never render dialogs from services.
- Strict TypeScript; avoid unnecessary any, duplicate domain types and raw casts. Existing Zod and React Hook Form for useful validation; backend enforces business integrity. No unrelated rewrites or cosmetic file moves.

## UI and accessibility
- Reuse Button, Card, Modal/Dialog, DataTable, fields, loading/error/empty/status primitives. CardSchool tokens and Hebrew RTL. One dominant action, low-frequency actions in accessible overflow; preserve confirmation for destructive operations. Action-row shadows consistent; embedded controls contextual.
- Loading, error, confirmed empty and populated states. No false zero/empty before fetch. Actionable Hebrew errors and pending-save state; no raw backend errors or new browser alerts.
- Keyboard, focus, semantic links/buttons, labels, touch targets, contrast, reduced motion. Verify mobile/tablet/desktop. Sortable tables show sort direction/aria-sort, default canonical rank ascending, numeric sort for numbers. Sorting does not mutate ranking.
- Navigable rows/cards keyboard accessible; nested actions independent. Share overlapping tournament summary/filter primitives without conflating Event and Tournament DTOs/permissions. Reuse shared editors.
- Large collections (Players, managed Tournaments, public Events) use server filtering/search/stable sort/pagination. Counts use total metadata or lightweight query, not full collections. Avoid N+1. URL filter/return state where specified.

## Live tournament safety
- Server snapshots, structural revisions, per-match result versions, separate timer versions. Preserve dirty sibling drafts; reject stale responses and show actionable conflicts.
- Connect only appropriate mounted scopes, reconcile entry/reconnect, cleanup on exit. Public channels carry only public identifiers. See [tournament](../product/tournaments.md), [inter-team](../INTER_TEAM_MEETINGS.md), [timers](../ROUND_TIMERS.md).
- Management fullscreen retains all editable controls. Projection is read-only for scores. Separate timer expansion; no auto-refresh that loses live edits.

## Verification and performance
Follow [AGENTS.md](../../AGENTS.md) and [TESTING.md](../TESTING.md). Test observable behavior and domain invariants at the lowest useful layer; browser visuals are separate. Backend authorization remains authoritative. Avoid duplicate requests, large assets and needless render work. Lazy-load heavy routes only when approved/measured; no unjustified dependencies or memoization.

## SPA architecture

Cardschool IL is a React Router + Vite single-page application and should remain a true SPA.

Normal user actions must not reload the entire document.

Avoid:
- `window.location.reload()`
- `window.location.href` for internal application routes
- raw `<a href="/internal-route">` when React Router navigation is appropriate

Prefer:
- `Link`
- `NavLink`
- `useNavigate`
- updating/refetching application state after mutations

After create/update/delete actions:
- update the relevant Redux/client state, or
- refetch the relevant resource, or
- refresh authenticated user data through the auth/store layer

Do not reload the whole page only to make changed data appear.

Preserve:
- browser history
- back/forward behavior
- direct route access
- route params
- mounted global providers/layout during route transitions

### Scroll position on navigation

Every navigation that changes the displayed application page/route must start at the **top of the destination page**.

Implement this once at the application/router/layout boundary rather than adding ad-hoc `window.scrollTo` calls to individual links/pages.

Requirements:
- normal `Link` / `NavLink` / `useNavigate` route changes scroll to the top
- browser back/forward to a different route also opens that route at the top
- clickable rows/cards that navigate to another page follow the same rule automatically
- data refreshes, mutations and local UI state changes that do not navigate to another page must not reset scroll
- explicit in-page anchor/hash navigation is the exception: when a link intentionally targets a section, honor that target instead of forcing the top
- preserve SPA navigation; do not reload the document to achieve this

### Route loading

Large route pages may be loaded with `React.lazy` + `Suspense` when this safely reduces the initial bundle.

Good lazy-loading candidates include substantial:
- management pages
- player dashboard pages
- public data-heavy pages

Do not lazy-load every small component.

Do not introduce Next.js, Remix, SSR, or a new routing framework.
React + Vite + React Router remains the frontend architecture.

---

## Shared components and accessibility

The following are current high-value extraction candidates.

This is a roadmap, not an instruction to create every component immediately.

### Generic UI candidates

Extract when repeated use is concrete:

- `PageHeader`
- `Modal` / `Dialog`
- `FormField`
- `FormActions`
- `EmptyState`
- `LoadingState`
- `ErrorState`
- `SearchField`
- `FilterBar`
- `StatusBadge`
- `ActionMenu`
- `DataTable` shell
- responsive table wrapper
- `ResponsiveCardGrid`

### Modal standard

The shared modal should preferably use the already-installed `@headlessui/react` Dialog.

It should support:
- correct dialog semantics
- `aria-modal`
- labelled title
- focus trap
- Escape dismissal when dismissal is allowed
- focus restoration
- keyboard accessibility
- explicit `type="button"` for close controls
- long-content scrolling
- configurable panel width

Keep the API small.
Do not build a universal modal framework.

### FormField standard

The shared field wrapper should support:
- label
- `htmlFor`
- required marker
- optional description/help text
- validation error
- `aria-describedby`
- `aria-invalid`

Keep input/select/textarea elements composable children.

---

## Homepage hero direct-manipulation rule
For the approved three-card homepage hero interaction:
- prefer native pointer/touch behavior and lightweight shared logic over a heavy carousel dependency
- support touch dragging with snap/settling
- keep card dimensions stable during interaction
- avoid layout-shifting scale effects
- keep interaction usable with mouse/trackpad when practical
- transition motion must respect `prefers-reduced-motion`
- the interaction is decorative and must not interfere with page scrolling or primary navigation


## Reusable Player editor
Player editing must not be page-owned by `AdminPlayers`.

Use a reusable domain boundary:
- shared `PlayerEditDialog` / form presentation
- reusable hook/controller for edit state, validation, upload state and save lifecycle
- existing service/Redux/API layer for persistence

Management pages should open the same editor by Player/id instead of copying form state and update handlers.

The Player editor modal must:
- use a viewport-bounded max height
- scroll the form body internally rather than overflowing the page
- keep dialog header and actions reachable
- use a responsive two-column form grid on desktop and one column on mobile
- allow naturally wide controls to span both columns

Do not put React dialog rendering inside an API service merely to make it callable from more pages. Reuse the UI component and its controller; keep transport/service code UI-agnostic.

## External Pokémon image derivation
For the approved team-player Pokémon list:
- validation/normalization and URL construction belong in a small domain utility, not inline JSX
- canonical input permits English letters and spaces only
- trim/collapse spaces, lowercase for the URL slug and replace spaces with hyphens
- centralize the base URL `https://r2.limitlesstcg.net/pokemon/gen9/`
- store names/domain values rather than persisting derived remote image URLs


## Reusable Team editor
Team settings use one shared `TeamEditDialog` rather than separate page-specific edit forms.

The dialog is opened from both the teams management list and managed team page. It owns presentation; reusable team-edit state/controller code may own form/upload/save lifecycle; the existing teams service/Redux layer remains responsible for transport/persistence.

Do not mix roster/player assignment UI into the canonical team-settings dialog.


## Updates / News management
Do not keep create/edit update dialogs as page-local overlay markup with duplicated form state.

Use the shared Modal/Dialog primitive and a small reusable update form where practical.

Update management must:
- use the real create/update/delete service mutations
- keep form validation separate from presentation JSX
- update/refetch canonical client state after mutations without full-page reload
- reuse shared ImageUpload for optional update images
- validate optional external URLs centrally
- preserve compatibility with legacy `content` records while presenting the field to users as **תיאור**


## Large management collections
For growing management datasets such as Players, use server-side pagination rather than loading the entire collection.

For **ניהול → שחקנים**:
- page/filter/search are request parameters and part of list state
- server applies authorization, filter/search and stable sort before skip/limit pagination
- response includes page metadata
- UI renders only the current page
- reset page to 1 when query/filter changes
- avoid duplicate client-side full-list filtering after a paged response


## Player-type field boundaries
The shared Player editor must branch cleanly by player type.

Regular/quarterly player fields:
- first name
- last name
- city
- active status

Team/All Stars player fields may additionally include the approved team-player profile fields and media.

Do not expose team-only media/profile controls to regular players.

The old regular-player `club` field is removed; both player types use canonical `city`.


## Footer contrast
The public footer must meet the same readability/contrast standard as the rest of the public site.

When touching the footer:
- ensure body text, secondary text and links have sufficient contrast against the footer background
- hover/focus states must remain clearly distinguishable
- do not rely on very low-opacity text for essential footer content
- preserve the existing footer structure unless a product requirement asks for a layout change
- verify both desktop and mobile presentation



## Route loading
Keep the home route and shared layout eager; lazy-load other route entry points with React.lazy and a Suspense boundary inside Layout. Do not statically import management pages from App, including named legacy redirects. The production build checks the manifest for a separate management entry and an initial static JavaScript budget. Keep provider components and context hooks in separate modules.
