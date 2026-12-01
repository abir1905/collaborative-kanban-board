import {
  AlertTriangle,
  FilterX,
  Plus,
  Search,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { PRIORITIES, type ConnectionState, type FilterState, type Priority } from "../types";

type ToolbarProps = {
  filters: FilterState;
  isFiltered: boolean;
  assignees: string[];
  connectionState: ConnectionState;
  simulateFail: boolean;
  onQueryChange: (q: string) => void;
  onPriorityChange: (priority: "" | Priority) => void;
  onAssigneeChange: (assignee: string) => void;
  onClearFilters: () => void;
  onToggleSimulateFail: () => void;
  onNewTask: () => void;
};

function ConnectionBadge({ state }: { state: ConnectionState }) {
  if (state === "connected") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        <Wifi className="h-3.5 w-3.5" />
        Live
      </span>
    );
  }
  if (state === "connecting") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
        <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
        Connecting
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
      <WifiOff className="h-3.5 w-3.5" />
      Reconnecting
    </span>
  );
}

export function Toolbar({
  filters,
  isFiltered,
  assignees,
  connectionState,
  simulateFail,
  onQueryChange,
  onPriorityChange,
  onAssigneeChange,
  onClearFilters,
  onToggleSimulateFail,
  onNewTask,
}: ToolbarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-xs">
              K
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900 sm:text-lg">
                Collaborative Kanban Board
              </h1>
            </div>
            <ConnectionBadge state={connectionState} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleSimulateFail}
              aria-pressed={simulateFail}
              title="Attach x-simulate-fail: true to write requests to test optimistic rollback"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                simulateFail
                  ? "bg-rose-600 text-white shadow-xs hover:bg-rose-700"
                  : "bg-slate-100 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Simulate API Failure: {simulateFail ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={onNewTask}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search tasks by title..."
              aria-label="Search tasks by title"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={filters.priority}
            onChange={(e) => onPriorityChange(e.target.value as "" | Priority)}
            aria-label="Filter by priority"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p.charAt(0).toUpperCase() + p.slice(1)} Priority
              </option>
            ))}
          </select>

          <select
            value={filters.assignee}
            onChange={(e) => onAssigneeChange(e.target.value)}
            aria-label="Filter by assignee"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Assignees</option>
            {assignees.map((assignee) => (
              <option key={assignee} value={assignee}>
                {assignee}
              </option>
            ))}
          </select>

          {isFiltered && (
            <>
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <FilterX className="h-3.5 w-3.5" />
                Clear filters
              </button>

              <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                Drag reordering disabled while filters are active
              </span>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
