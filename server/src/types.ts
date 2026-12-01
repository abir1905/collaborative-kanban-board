export type Priority = "low" | "medium" | "high";

export type ColumnStatus = "Backlog" | "Todo" | "In Progress" | "Done";

export const COLUMNS: readonly ColumnStatus[] = [
  "Backlog",
  "Todo",
  "In Progress",
  "Done",
] as const;

export const PRIORITIES: readonly Priority[] = ["low", "medium", "high"] as const;

export type Task = {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  assignee: string;
  status: ColumnStatus;
  position: number;
  updatedAt: string; // ISO timestamp
};

export type CreateTaskInput = {
  title: string;
  description?: string | undefined;
  priority?: Priority | undefined;
  assignee?: string | undefined;
  status?: ColumnStatus | undefined;
  position?: number | undefined;
};

export type UpdateTaskInput = {
  title?: string | undefined;
  description?: string | undefined;
  priority?: Priority | undefined;
  assignee?: string | undefined;
  status?: ColumnStatus | undefined;
  position?: number | undefined;
};

export type SseEventMap = {
  "task:created": Task;
  "task:updated": Task;
  "task:deleted": { id: string; deletedAt: string };
};

export type SseEventName = keyof SseEventMap;

export function isValidPriority(value: unknown): value is Priority {
  return typeof value === "string" && (PRIORITIES as readonly string[]).includes(value);
}

export function isValidStatus(value: unknown): value is ColumnStatus {
  return typeof value === "string" && (COLUMNS as readonly string[]).includes(value);
}
