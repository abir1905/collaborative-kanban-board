import { PRIORITIES, type FilterState, type Priority, type Task } from "../types.ts";

export function isPriorityFilter(value: string | null): value is Priority {
  return value !== null && (PRIORITIES as readonly string[]).includes(value);
}

export function readFiltersFromUrl(search: string = window.location.search): FilterState {
  const params = new URLSearchParams(search);
  const q = params.get("q") ?? "";
  const rawPriority = params.get("priority");
  const priority: "" | Priority = isPriorityFilter(rawPriority) ? rawPriority : "";
  const assignee = params.get("assignee") ?? "";
  return { q, priority, assignee };
}

export function writeFiltersToUrl(filters: FilterState): void {
  const params = new URLSearchParams();
  if (filters.q.length > 0) {
    params.set("q", filters.q);
  }
  if (filters.priority) {
    params.set("priority", filters.priority);
  }
  if (filters.assignee) {
    params.set("assignee", filters.assignee);
  }

  const query = params.toString();
  const nextUrl = query
    ? `${window.location.pathname}?${query}${window.location.hash}`
    : `${window.location.pathname}${window.location.hash}`;

  window.history.replaceState(null, "", nextUrl);
}

export function hasActiveFilters(filters: FilterState): boolean {
  return (
    filters.q.trim().length > 0 ||
    filters.priority !== "" ||
    filters.assignee !== ""
  );
}

export function filterTasks(tasks: readonly Task[], filters: FilterState): Task[] {
  const normalizedQuery = filters.q.trim().toLowerCase();

  return tasks.filter((task) => {
    if (normalizedQuery && !task.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    if (filters.priority && task.priority !== filters.priority) {
      return false;
    }
    if (filters.assignee && task.assignee !== filters.assignee) {
      return false;
    }
    return true;
  });
}
