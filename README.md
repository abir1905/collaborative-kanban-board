# Collaborative Kanban Board

A real-time collaborative Kanban board built with React, TypeScript, Tailwind CSS, `@dnd-kit`, Node.js/Express, SQLite (`better-sqlite3`), and Server-Sent Events (SSE).

---

## 1. How to Install and Run

### Prerequisites
- Node.js 20+ (verified with Node v24.16.0 and npm 12.2.3)

### Backend (`server/`)
```bash
cd server
npm install
npm run dev
```
- Starts the Express API and SSE server on `http://localhost:3001` (override with `PORT`).
- Initializes `server/kanban.sqlite` (override with `DB_PATH`) with WAL mode enabled and seeds 8 sample tasks across `Backlog`, `Todo`, `In Progress`, and `Done` on first run via `seedIfEmpty()` in `server/src/db.ts`.
- Additional server scripts:
  - `npm run seed` — seeds empty database (`npm run seed -- --reset` clears and reseeds via `server/src/seed.ts`).
  - `npm run build` — compiles TypeScript (`tsc`) into `server/dist/`.
  - `npm start` — runs the compiled production server (`node dist/index.js`).
  - `npm test` — runs backend integration tests (`node --test test/*.test.mts`).

### Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
- Starts Vite on `http://localhost:5173` (or next available port) and proxies `/api/*` requests to `http://localhost:3001` (`client/vite.config.ts`).
- For production or separate-origin deployments, set `VITE_API_URL` (used by `API_BASE` in `client/src/api/tasks.ts` and `EventSource` in `client/src/hooks/useBoardSync.ts`).
- Additional client scripts:
  - `npm test` — runs unit tests for fractional positioning and URL/filter helpers (`node --test test/*.test.mts`).
  - `npm run build` — runs `tsc --noEmit -p tsconfig.app.json && vite build` into `client/dist/`.

---

## 2. What Is Complete and What Is Not

### Complete
- **4-Column Kanban Board**: Ordered columns (`Backlog`, `Todo`, `In Progress`, `Done`) backed by SQLite with an indexed `(status, position)` table (`tasks` in `server/src/db.ts`).
- **REST & SSE API** (`server/src/routes/board.ts`):
  - `GET /api/board`
  - `POST /api/tasks`
  - `PATCH /api/tasks/:id`
  - `DELETE /api/tasks/:id`
  - `GET /api/events`
  - `GET /api/health`
- **Fractional Drag-and-Drop Reordering**: Cross-column moves and within-column reordering via `@dnd-kit` (`Board.tsx`, `Column.tsx`, `TaskCard.tsx`) using `computeDropPosition()` in `client/src/utils/position.ts` (`1000` for empty column, `first / 2` at top, `last + 1000` at bottom, `(prev + next) / 2` between cards). Fires a single `PATCH /api/tasks/:id` per drop and automatically disables drag reordering when search or filters are active.
- **Task Detail & CRUD Modal** (`client/src/components/TaskModal.tsx`): Create tasks, view/edit `title`, `description`, `priority`, `assignee`, and `status`, and delete tasks with two-step confirmation.
- **Combined Search & Filters Synced to URL** (`useUrlFilters.ts`, `filters.ts`, `Toolbar.tsx`): Title search (`q`), `priority`, and `assignee` combine with logical AND and sync bidirectionally to query parameters via `window.history.replaceState` so page reloads restore the exact filter state.
- **Optimistic Updates & Failure Simulation**: Snapshot rollback + error toast alerts (`useBoardSync.ts`, `useToasts.ts`, `ToastContainer.tsx`), plus a header **Simulate API Failure** toggle (`x-simulate-fail: true`) and backend `simulateFailMiddleware` (`x-simulate-fail: true` or `?fail=true`) returning HTTP `500`.
- **Real-Time Multi-User SSE Sync & Conflict Protection**: Live updates across browser tabs without reloads while protecting in-flight mutations and open modal edits.
- **Automated Tests**: Backend API/SSE/failure-simulation integration tests (`server/test/board.test.mts`) and frontend utility unit tests (`client/test/utils.test.mts`).

### Not Included / Out of Scope
- User authentication / multi-user accounts and per-user presence cursors.
- Multiple boards / workspaces (single shared board per SQLite database).
- Offline mutation queue or automatic retry after reconnect (failed writes roll back immediately with an error toast; SSE auto-reconnects via native `EventSource`).
- Periodic position compaction when a slot is halved more than ~50 consecutive times (IEEE-754 double precision limit).

---

## 3. How Optimistic Updates and Rollback Work

1. **Pre-Mutation Snapshot**:
   - For modal creates, edits, and deletes, `createTask`, `updateTask`, and `deleteTask` in `client/src/hooks/useBoardSync.ts` read the current authoritative list from `tasksRef.current` into a local `snapshot` variable before mutating state.
   - For drag-and-drop, `handleDragStart` in `client/src/components/Board.tsx` captures `dragSnapshotRef.current = allTasks` before `handleDragOver` applies any cross-column visual preview. `handleDragEnd` passes that pre-drag `snapshot` into `onMoveTask` (`moveTask` in `useBoardSync.ts`). If the user cancels the drag (`handleDragCancel`) or drops back in the original slot, `onSetTasks(() => snapshot)` restores state with zero API calls.
2. **Immediate Optimistic UI Update**:
   - `applyTasks` updates React state (`setTasks`) and `tasksRef.current` immediately:
     - `createTask` inserts a temporary task (`makeTempId()`, prefixed with `temp-`) at the end of the target column (`lastPos + 1000`).
     - `updateTask` and `moveTask` apply the patched fields and a provisional ISO `updatedAt`, then re-sort via `sortTasks`.
     - `deleteTask` filters the task out immediately.
3. **Failure Handling & Rollback**:
   - Every write request calls `createTaskRequest`, `updateTaskRequest`, or `deleteTaskRequest` in `client/src/api/tasks.ts`. When the header toggle is enabled, `buildWriteHeaders` attaches `"x-simulate-fail": "true"`, causing `simulateFailMiddleware` (`server/src/middleware/simulateFail.ts`) to return HTTP `500` before touching SQLite or broadcasting SSE events.
   - Inside the `catch` block of `createTask`, `updateTask`, `moveTask`, and `deleteTask`, `applyTasks(() => snapshot)` restores the exact pre-mutation board state and `addToast` (`client/src/hooks/useToasts.ts`) displays an error alert via `ToastContainer` (`client/src/components/ToastContainer.tsx`).

---

## 4. How Real-Time SSE Events Are Applied Without Overwriting Local Changes

The backend broadcasts `task:created`, `task:updated`, and `task:deleted` frames from `createSseHub` (`server/src/sse.ts`) whenever `createBoardRouter` (`server/src/routes/board.ts`) commits a write. On the client, `useBoardSync` (`client/src/hooks/useBoardSync.ts`) subscribes to `${API_BASE}/api/events` via `EventSource` and guards incoming events with four mechanisms:

1. **In-Flight Mutation Lock (`pendingMutationsRef`)**:
   - Before firing a `POST`, `PATCH`, or `DELETE` request, `useBoardSync` adds the task ID (or `temp-*` ID for creates) to `pendingMutationsRef.current` (`Set<string>`), removing it in `finally`.
   - `onUpdated` and `onDeleted` immediately ignore any SSE event whose `id` is currently in `pendingMutationsRef.current`, preventing an earlier broadcast or self-echo from overwriting an in-flight local change.
2. **Timestamp Comparison (`updatedAt`)**:
   - `onUpdated` compares `Date.parse(incoming.updatedAt) <= Date.parse(local.updatedAt)` against the current local task and drops stale or out-of-order updates.
3. **Active Modal Edit Protection (`editingTaskIdRef` & `remoteConflict`)**:
   - Opening a task in `TaskModal` (`openEditModal` in `client/src/App.tsx`) sets `editingTaskIdRef.current = task.id`.
   - When `onUpdated` or `onDeleted` arrives for `editingTaskIdRef.current`, `useBoardSync` **does not** overwrite the task in `tasks` or clobber the form draft in `TaskModal`. Instead, it sets `remoteConflict` (`{ type: "updated", task }` or `{ type: "deleted", taskId }`), rendering a non-intrusive banner inside `TaskModal` with a **Load latest** button (`handleLoadRemote` -> `applyRemoteUpdateToBoard`) so the user can either pull the remote changes or save their own edits.
4. **Create Event Deduplication (`onCreated` + `POST` Reconciliation)**:
   - `onCreated` checks `prev.some((t) => t.id === incoming.id)` before appending, preventing duplicate cards from React `StrictMode` double-effect cycles.
   - When `createTask`'s `POST` resolves, it removes any already-received SSE copy (`prev.filter((t) => t.id !== created.id)`) and replaces the temporary `temp-*` card with the authoritative server `Task`.

---

## 5. Coding Agents Used

- **Google Antigravity** — used for architecture planning, backend/frontend scaffolding, test generation, and verification.
