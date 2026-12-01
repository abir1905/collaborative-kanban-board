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

export type CreateTaskPayload = {
  title: string;
  description?: string;
  priority?: Priority;
  assignee?: string;
  status?: ColumnStatus;
  position?: number;
};

export type UpdateTaskPayload = {
  title?: string;
  description?: string;
  priority?: Priority;
  assignee?: string;
  status?: ColumnStatus;
  position?: number;
};

export type FilterState = {
  q: string;
  priority: "" | Priority;
  assignee: string;
};

export type ToastMessage = {
  id: string;
  type: "error" | "info" | "success";
  title: string;
  description?: string;
};

export type ConnectionState = "connecting" | "connected" | "disconnected";
