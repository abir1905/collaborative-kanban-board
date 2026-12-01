import type {
  ColumnStatus,
  CreateTaskPayload,
  Task,
  UpdateTaskPayload,
} from "../types";

export const API_BASE = import.meta.env.VITE_API_URL || "";

export type BoardResponse = {
  columns: ColumnStatus[];
  tasks: Task[];
};

export type MutationOptions = {
  simulateFail?: boolean;
};

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data && typeof data.error === "string" && data.error.length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON error body
  }
  return `Request failed with status ${res.status}`;
}

function buildWriteHeaders(options?: MutationOptions): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options?.simulateFail) {
    headers["x-simulate-fail"] = "true";
  }
  return headers;
}

export async function fetchBoard(): Promise<BoardResponse> {
  const res = await fetch(`${API_BASE}/api/board`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as BoardResponse;
}

export async function createTaskRequest(
  payload: CreateTaskPayload,
  options?: MutationOptions,
): Promise<Task> {
  const res = await fetch(`${API_BASE}/api/tasks`, {
    method: "POST",
    headers: buildWriteHeaders(options),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as Task;
}

export async function updateTaskRequest(
  id: string,
  payload: UpdateTaskPayload,
  options?: MutationOptions,
): Promise<Task> {
  const res = await fetch(`${API_BASE}/api/tasks/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: buildWriteHeaders(options),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as Task;
}

export async function deleteTaskRequest(
  id: string,
  options?: MutationOptions,
): Promise<{ id: string }> {
  const headers: Record<string, string> = {};
  if (options?.simulateFail) {
    headers["x-simulate-fail"] = "true";
  }
  const res = await fetch(`${API_BASE}/api/tasks/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as { id: string };
}
