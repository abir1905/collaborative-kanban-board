import { randomUUID } from "node:crypto";
import path from "node:path";
import Database from "better-sqlite3";
import type {
  ColumnStatus,
  CreateTaskInput,
  Priority,
  Task,
  UpdateTaskInput,
} from "./types";

type TaskRow = {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  assignee: string;
  status: ColumnStatus;
  position: number;
  updated_at: string;
};

export type TaskSeed = Omit<Task, "id" | "updatedAt">;

export const SEED_TASKS: readonly TaskSeed[] = [
  {
    title: "Design OAuth2 token refresh flow",
    description:
      "Draft sequence diagram and edge-case handling for expired refresh tokens across multiple tabs.",
    priority: "high",
    assignee: "Alice",
    status: "Backlog",
    position: 1000,
  },
  {
    title: "Add keyboard shortcuts help dialog",
    description:
      "Show quick modal when pressing '?' with shortcuts for creating tasks and clearing filters.",
    priority: "low",
    assignee: "Bob",
    status: "Backlog",
    position: 2000,
  },
  {
    title: "Implement fractional card reordering",
    description:
      "Calculate midpoint positions on drop so only a single PATCH request updates task order.",
    priority: "high",
    assignee: "Charlie",
    status: "Todo",
    position: 1000,
  },
  {
    title: "Sync search and filters to URL params",
    description:
      "Persist q, priority, and assignee in URLSearchParams via history.replaceState.",
    priority: "medium",
    assignee: "Alice",
    status: "Todo",
    position: 2000,
  },
  {
    title: "Build SSE real-time conflict guard",
    description:
      "Track pendingMutations and editingTaskId so incoming remote updates never clobber local edits.",
    priority: "high",
    assignee: "Diana",
    status: "In Progress",
    position: 1000,
  },
  {
    title: "Create optimistic rollback toast alerts",
    description:
      "Revert board state snapshot when API returns 500 and display an actionable error toast.",
    priority: "medium",
    assignee: "Bob",
    status: "In Progress",
    position: 2000,
  },
  {
    title: "Set up SQLite WAL schema and indexes",
    description:
      "Create tasks table with status+position index for fast ordered board fetches.",
    priority: "medium",
    assignee: "Charlie",
    status: "Done",
    position: 1000,
  },
  {
    title: "Configure Vite dev proxy for /api",
    description:
      "Proxy REST and SSE traffic from the React client to the Express backend on port 3001.",
    priority: "low",
    assignee: "Diana",
    status: "Done",
    position: 2000,
  },
] as const;

export type TaskStore = {
  db: Database.Database;
  getAllTasks: () => Task[];
  getTaskById: (id: string) => Task | undefined;
  createTask: (input: CreateTaskInput) => Task;
  updateTask: (id: string, input: UpdateTaskInput) => Task | undefined;
  deleteTask: (id: string) => boolean;
  seedIfEmpty: () => number;
  reseed: () => number;
  close: () => void;
};

function mapRowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    assignee: row.assignee,
    status: row.status,
    position: row.position,
    updatedAt: row.updated_at,
  };
}

/**
 * Opens or creates the SQLite database, ensures schema/indexes exist,
 * and returns a typed TaskStore interface.
 */
export function createTaskStore(
  dbPath: string = process.env.DB_PATH || path.resolve(process.cwd(), "kanban.sqlite"),
): TaskStore {
  const db = new Database(dbPath);
  if (dbPath !== ":memory:") {
    db.pragma("journal_mode = WAL");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
      assignee TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('Backlog', 'Todo', 'In Progress', 'Done')),
      position REAL NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_status_position
      ON tasks (status, position);
  `);

  const selectAllStmt = db.prepare<[], TaskRow>(
    "SELECT * FROM tasks ORDER BY position ASC, updated_at ASC, id ASC",
  );
  const selectByIdStmt = db.prepare<[string], TaskRow>(
    "SELECT * FROM tasks WHERE id = ?",
  );
  const maxPositionStmt = db.prepare<[ColumnStatus], { maxPos: number }>(
    "SELECT COALESCE(MAX(position), 0) AS maxPos FROM tasks WHERE status = ?",
  );
  const insertStmt = db.prepare<
    [string, string, string, Priority, string, ColumnStatus, number, string]
  >(
    `INSERT INTO tasks (id, title, description, priority, assignee, status, position, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const updateStmt = db.prepare<
    [string, string, Priority, string, ColumnStatus, number, string, string]
  >(
    `UPDATE tasks
     SET title = ?, description = ?, priority = ?, assignee = ?, status = ?, position = ?, updated_at = ?
     WHERE id = ?`,
  );
  const deleteStmt = db.prepare<[string]>("DELETE FROM tasks WHERE id = ?");
  const countStmt = db.prepare<[], { count: number }>(
    "SELECT COUNT(*) AS count FROM tasks",
  );

  function getAllTasks(): Task[] {
    return selectAllStmt.all().map(mapRowToTask);
  }

  function getTaskById(id: string): Task | undefined {
    const row = selectByIdStmt.get(id);
    return row ? mapRowToTask(row) : undefined;
  }

  function createTask(input: CreateTaskInput): Task {
    const status: ColumnStatus = input.status ?? "Backlog";
    const position =
      input.position !== undefined
        ? input.position
        : (maxPositionStmt.get(status)?.maxPos ?? 0) + 1000;

    const task: Task = {
      id: randomUUID(),
      title: input.title,
      description: input.description ?? "",
      priority: input.priority ?? "medium",
      assignee: input.assignee ?? "",
      status,
      position,
      updatedAt: new Date().toISOString(),
    };

    insertStmt.run(
      task.id,
      task.title,
      task.description,
      task.priority,
      task.assignee,
      task.status,
      task.position,
      task.updatedAt,
    );

    return task;
  }

  function updateTask(id: string, input: UpdateTaskInput): Task | undefined {
    const existing = getTaskById(id);
    if (!existing) {
      return undefined;
    }

    const updated: Task = {
      id: existing.id,
      title: input.title ?? existing.title,
      description: input.description ?? existing.description,
      priority: input.priority ?? existing.priority,
      assignee: input.assignee ?? existing.assignee,
      status: input.status ?? existing.status,
      position: input.position ?? existing.position,
      updatedAt: new Date().toISOString(),
    };

    updateStmt.run(
      updated.title,
      updated.description,
      updated.priority,
      updated.assignee,
      updated.status,
      updated.position,
      updated.updatedAt,
      updated.id,
    );

    return updated;
  }

  function deleteTask(id: string): boolean {
    const result = deleteStmt.run(id);
    return result.changes > 0;
  }

  const insertSeedBatch = db.transaction((seeds: readonly TaskSeed[]) => {
    const now = Date.now();
    seeds.forEach((seed, index) => {
      const updatedAt = new Date(now + index).toISOString();
      insertStmt.run(
        randomUUID(),
        seed.title,
        seed.description,
        seed.priority,
        seed.assignee,
        seed.status,
        seed.position,
        updatedAt,
      );
    });
    return seeds.length;
  });

  function seedIfEmpty(): number {
    const count = countStmt.get()?.count ?? 0;
    if (count > 0) {
      return 0;
    }
    return insertSeedBatch(SEED_TASKS);
  }

  function reseed(): number {
    const runReseed = db.transaction(() => {
      db.exec("DELETE FROM tasks");
      return insertSeedBatch(SEED_TASKS);
    });
    return runReseed();
  }

  function close(): void {
    db.close();
  }

  return {
    db,
    getAllTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask,
    seedIfEmpty,
    reseed,
    close,
  };
}
