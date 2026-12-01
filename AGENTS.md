# Project Rules & Architecture

## Tech Stack
- **Frontend (client/):** React, TypeScript, Vite, Tailwind CSS, @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities, lucide-react
- **Backend (server/):** Node.js, Express, TypeScript (tsx), better-sqlite3, cors, Server-Sent Events (SSE)

## Exact Data Contract
export type Task = {
  id: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  assignee: string;
  status: "Backlog" | "Todo" | "In Progress" | "Done";
  position: number;
  updatedAt: string; // ISO timestamp
};

## Non-Negotiable Rules
1. **Fractional Positioning:** Never re-index all tasks on drag. Compute midpoint (prev + next) / 2 (or first / 2 at top, last + 1000 at bottom) so only a single PATCH /api/tasks/:id fires per drag. Disable drag-and-drop reordering when search or filters are active.
2. **Optimistic Updates & Rollback:** Snapshot task state before mutating. Apply UI changes immediately. On API failure, revert to the snapshot and show an error toast. Support an x-simulate-fail: true header or ?fail=true query flag on backend write routes to test rollbacks.
3. **Real-Time Conflict Protection:** Track in-flight task IDs in a pendingMutations ref/set. Ignore incoming SSE updated/deleted events for any ID currently in pendingMutations, and never overwrite a task if incoming.updatedAt <= local.updatedAt or while that task is actively being edited in the modal. Deduplicate created events by task.id to avoid React StrictMode duplicates.
4. **URL State:** Sync q (search), priority, and assignee with URLSearchParams using window.history.replaceState so refreshing restores filters.
