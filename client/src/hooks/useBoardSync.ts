import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_BASE,
  createTaskRequest,
  deleteTaskRequest,
  fetchBoard,
  updateTaskRequest,
} from "../api/tasks";
import type {
  ColumnStatus,
  ConnectionState,
  CreateTaskPayload,
  Task,
  ToastMessage,
  UpdateTaskPayload,
} from "../types";
import { getColumnTasks, sortTasks } from "../utils/position";

export type RemoteConflict =
  | { type: "updated"; task: Task }
  | { type: "deleted"; taskId: string }
  | null;

type UseBoardSyncParams = {
  simulateFail: boolean;
  addToast: (toast: Omit<ToastMessage, "id">) => void;
};

function makeTempId(): string {
  const uid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  return `temp-${uid}`;
}

export function useBoardSync({ simulateFail, addToast }: UseBoardSyncParams) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("connecting");
  const [editingTaskId, setEditingTaskIdState] = useState<string | null>(null);
  const [remoteConflict, setRemoteConflict] = useState<RemoteConflict>(null);

  const tasksRef = useRef<Task[]>([]);
  const pendingMutationsRef = useRef<Set<string>>(new Set());
  const editingTaskIdRef = useRef<string | null>(null);
  const simulateFailRef = useRef<boolean>(simulateFail);

  tasksRef.current = tasks;
  simulateFailRef.current = simulateFail;

  const setEditingTaskId = useCallback((id: string | null) => {
    editingTaskIdRef.current = id;
    setEditingTaskIdState(id);
    setRemoteConflict(null);
  }, []);

  const clearRemoteConflict = useCallback(() => {
    setRemoteConflict(null);
  }, []);

  const applyTasks = useCallback((updater: (prev: Task[]) => Task[]) => {
    setTasks((prev) => {
      const next = updater(prev);
      tasksRef.current = next;
      return next;
    });
  }, []);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchBoard();
      applyTasks(() => sortTasks(data.tasks));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load Kanban board";
      setLoadError(message);
      addToast({
        type: "error",
        title: "Failed to load board",
        description: message,
      });
    } finally {
      setLoading(false);
    }
  }, [addToast, applyTasks]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Real-time SSE connection with pendingMutations, updatedAt, and active-modal guards
  useEffect(() => {
    setConnectionState("connecting");
    const eventSource = new EventSource(`${API_BASE}/api/events`);

    const onConnected = (): void => {
      setConnectionState("connected");
    };

    const onCreated = (evt: MessageEvent<string>): void => {
      const incoming = JSON.parse(evt.data) as Task;
      applyTasks((prev) => {
        if (prev.some((t) => t.id === incoming.id)) {
          return prev;
        }
        return sortTasks([...prev, incoming]);
      });
    };

    const onUpdated = (evt: MessageEvent<string>): void => {
      const incoming = JSON.parse(evt.data) as Task;

      if (pendingMutationsRef.current.has(incoming.id)) {
        return;
      }

      const local = tasksRef.current.find((t) => t.id === incoming.id);
      if (local && Date.parse(incoming.updatedAt) <= Date.parse(local.updatedAt)) {
        return;
      }

      if (editingTaskIdRef.current === incoming.id) {
        setRemoteConflict({ type: "updated", task: incoming });
        return;
      }

      applyTasks((prev) => {
        const current = prev.find((t) => t.id === incoming.id);
        if (
          current &&
          Date.parse(incoming.updatedAt) <= Date.parse(current.updatedAt)
        ) {
          return prev;
        }
        const exists = Boolean(current);
        const next = exists
          ? prev.map((t) => (t.id === incoming.id ? incoming : t))
          : [...prev, incoming];
        return sortTasks(next);
      });
    };

    const onDeleted = (evt: MessageEvent<string>): void => {
      const payload = JSON.parse(evt.data) as { id: string; deletedAt?: string };

      if (pendingMutationsRef.current.has(payload.id)) {
        return;
      }

      if (editingTaskIdRef.current === payload.id) {
        setRemoteConflict({ type: "deleted", taskId: payload.id });
        return;
      }

      applyTasks((prev) => prev.filter((t) => t.id !== payload.id));
    };

    eventSource.onopen = () => {
      setConnectionState("connected");
    };
    eventSource.onerror = () => {
      setConnectionState("disconnected");
    };

    eventSource.addEventListener("connected", onConnected);
    eventSource.addEventListener("task:created", onCreated);
    eventSource.addEventListener("task:updated", onUpdated);
    eventSource.addEventListener("task:deleted", onDeleted);

    return () => {
      eventSource.removeEventListener("connected", onConnected);
      eventSource.removeEventListener("task:created", onCreated);
      eventSource.removeEventListener("task:updated", onUpdated);
      eventSource.removeEventListener("task:deleted", onDeleted);
      eventSource.close();
    };
  }, [applyTasks]);

  const applyRemoteUpdateToBoard = useCallback(
    (remoteTask: Task) => {
      applyTasks((prev) => {
        const exists = prev.some((t) => t.id === remoteTask.id);
        const next = exists
          ? prev.map((t) => (t.id === remoteTask.id ? remoteTask : t))
          : [...prev, remoteTask];
        return sortTasks(next);
      });
      setRemoteConflict(null);
    },
    [applyTasks],
  );

  const createTask = useCallback(
    async (payload: CreateTaskPayload): Promise<Task | null> => {
      const snapshot = tasksRef.current;
      const targetStatus: ColumnStatus = payload.status ?? "Backlog";
      const columnTasks = getColumnTasks(snapshot, targetStatus);
      const lastPos =
        columnTasks.length > 0
          ? columnTasks[columnTasks.length - 1]!.position
          : 0;
      const tempId = makeTempId();

      const optimisticTask: Task = {
        id: tempId,
        title: payload.title.trim(),
        description: payload.description ?? "",
        priority: payload.priority ?? "medium",
        assignee: payload.assignee?.trim() ?? "",
        status: targetStatus,
        position: payload.position ?? lastPos + 1000,
        updatedAt: new Date().toISOString(),
      };

      pendingMutationsRef.current.add(tempId);
      applyTasks((prev) => sortTasks([...prev, optimisticTask]));

      try {
        const created = await createTaskRequest(payload, {
          simulateFail: simulateFailRef.current,
        });
        applyTasks((prev) => {
          const withoutDuplicate = prev.filter((t) => t.id !== created.id);
          const replaced = withoutDuplicate.some((t) => t.id === tempId)
            ? withoutDuplicate.map((t) => (t.id === tempId ? created : t))
            : [...withoutDuplicate, created];
          return sortTasks(replaced);
        });
        return created;
      } catch (err) {
        applyTasks(() => snapshot);
        addToast({
          type: "error",
          title: "Create failed — rolled back",
          description:
            err instanceof Error ? err.message : "Could not create task.",
        });
        return null;
      } finally {
        pendingMutationsRef.current.delete(tempId);
      }
    },
    [addToast, applyTasks],
  );

  const updateTask = useCallback(
    async (id: string, payload: UpdateTaskPayload): Promise<Task | null> => {
      const snapshot = tasksRef.current;
      const existing = snapshot.find((t) => t.id === id);
      if (!existing) {
        return null;
      }

      const optimisticTask: Task = {
        ...existing,
        ...payload,
        title: payload.title !== undefined ? payload.title.trim() : existing.title,
        assignee:
          payload.assignee !== undefined
            ? payload.assignee.trim()
            : existing.assignee,
        updatedAt: new Date().toISOString(),
      };

      pendingMutationsRef.current.add(id);
      applyTasks((prev) =>
        sortTasks(prev.map((t) => (t.id === id ? optimisticTask : t))),
      );

      try {
        const updated = await updateTaskRequest(id, payload, {
          simulateFail: simulateFailRef.current,
        });
        applyTasks((prev) =>
          sortTasks(prev.map((t) => (t.id === id ? updated : t))),
        );
        return updated;
      } catch (err) {
        applyTasks(() => snapshot);
        addToast({
          type: "error",
          title: "Update failed — rolled back",
          description:
            err instanceof Error ? err.message : "Could not update task.",
        });
        return null;
      } finally {
        pendingMutationsRef.current.delete(id);
      }
    },
    [addToast, applyTasks],
  );

  const moveTask = useCallback(
    async (
      id: string,
      status: ColumnStatus,
      position: number,
      preDragSnapshot?: Task[],
    ): Promise<boolean> => {
      const snapshot = preDragSnapshot ?? tasksRef.current;
      const existing = snapshot.find((t) => t.id === id);
      if (!existing) {
        return false;
      }

      const optimisticTask: Task = {
        ...existing,
        status,
        position,
        updatedAt: new Date().toISOString(),
      };

      pendingMutationsRef.current.add(id);
      applyTasks((prev) =>
        sortTasks(prev.map((t) => (t.id === id ? optimisticTask : t))),
      );

      try {
        const updated = await updateTaskRequest(
          id,
          { status, position },
          { simulateFail: simulateFailRef.current },
        );
        applyTasks((prev) =>
          sortTasks(prev.map((t) => (t.id === id ? updated : t))),
        );
        return true;
      } catch (err) {
        applyTasks(() => snapshot);
        addToast({
          type: "error",
          title: "Move failed — rolled back",
          description:
            err instanceof Error ? err.message : "Could not move task.",
        });
        return false;
      } finally {
        pendingMutationsRef.current.delete(id);
      }
    },
    [addToast, applyTasks],
  );

  const deleteTask = useCallback(
    async (id: string): Promise<boolean> => {
      const snapshot = tasksRef.current;
      pendingMutationsRef.current.add(id);
      applyTasks((prev) => prev.filter((t) => t.id !== id));

      try {
        await deleteTaskRequest(id, {
          simulateFail: simulateFailRef.current,
        });
        return true;
      } catch (err) {
        applyTasks(() => snapshot);
        addToast({
          type: "error",
          title: "Delete failed — rolled back",
          description:
            err instanceof Error ? err.message : "Could not delete task.",
        });
        return false;
      } finally {
        pendingMutationsRef.current.delete(id);
      }
    },
    [addToast, applyTasks],
  );

  return {
    tasks,
    setTasks: applyTasks,
    loading,
    loadError,
    connectionState,
    editingTaskId,
    setEditingTaskId,
    remoteConflict,
    clearRemoteConflict,
    applyRemoteUpdateToBoard,
    reloadBoard: loadBoard,
    createTask,
    updateTask,
    moveTask,
    deleteTask,
  };
}
