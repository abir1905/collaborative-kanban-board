import { Router } from "express";
import type { TaskStore } from "../db";
import { simulateFailMiddleware } from "../middleware/simulateFail";
import type { SseHub } from "../sse";
import {
  COLUMNS,
  isValidPriority,
  isValidStatus,
  type CreateTaskInput,
  type UpdateTaskInput,
} from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getParamId(param: string | string[] | undefined): string {
  return typeof param === "string" ? param : "";
}

/**
 * Mounts REST and SSE routes for the Kanban board.
 */
export function createBoardRouter(store: TaskStore, sse: SseHub): Router {
  const router = Router();

  router.get("/board", (_req, res) => {
    const tasks = store.getAllTasks();
    res.json({ columns: COLUMNS, tasks });
  });

  router.get("/events", (req, res) => {
    sse.addClient(req, res);
  });

  router.post("/tasks", simulateFailMiddleware, (req, res) => {
    if (!isRecord(req.body)) {
      res.status(400).json({ error: "Request body must be a JSON object" });
      return;
    }

    const rawTitle = req.body.title;
    if (typeof rawTitle !== "string" || rawTitle.trim().length === 0) {
      res.status(400).json({ error: "title is required and must be a non-empty string" });
      return;
    }

    const input: CreateTaskInput = {
      title: rawTitle.trim(),
    };

    if (req.body.description !== undefined) {
      if (typeof req.body.description !== "string") {
        res.status(400).json({ error: "description must be a string" });
        return;
      }
      input.description = req.body.description;
    }

    if (req.body.priority !== undefined) {
      if (!isValidPriority(req.body.priority)) {
        res.status(400).json({ error: "priority must be 'low', 'medium', or 'high'" });
        return;
      }
      input.priority = req.body.priority;
    }

    if (req.body.assignee !== undefined) {
      if (typeof req.body.assignee !== "string") {
        res.status(400).json({ error: "assignee must be a string" });
        return;
      }
      input.assignee = req.body.assignee.trim();
    }

    if (req.body.status !== undefined) {
      if (!isValidStatus(req.body.status)) {
        res
          .status(400)
          .json({ error: "status must be 'Backlog', 'Todo', 'In Progress', or 'Done'" });
        return;
      }
      input.status = req.body.status;
    }

    if (req.body.position !== undefined) {
      if (typeof req.body.position !== "number" || !Number.isFinite(req.body.position)) {
        res.status(400).json({ error: "position must be a finite number" });
        return;
      }
      input.position = req.body.position;
    }

    const created = store.createTask(input);
    sse.broadcast("task:created", created);
    res.status(201).json(created);
  });

  router.patch("/tasks/:id", simulateFailMiddleware, (req, res) => {
    const id = getParamId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Task id is required" });
      return;
    }

    if (!isRecord(req.body)) {
      res.status(400).json({ error: "Request body must be a JSON object" });
      return;
    }

    const input: UpdateTaskInput = {};

    if (req.body.title !== undefined) {
      if (typeof req.body.title !== "string" || req.body.title.trim().length === 0) {
        res.status(400).json({ error: "title must be a non-empty string" });
        return;
      }
      input.title = req.body.title.trim();
    }

    if (req.body.description !== undefined) {
      if (typeof req.body.description !== "string") {
        res.status(400).json({ error: "description must be a string" });
        return;
      }
      input.description = req.body.description;
    }

    if (req.body.priority !== undefined) {
      if (!isValidPriority(req.body.priority)) {
        res.status(400).json({ error: "priority must be 'low', 'medium', or 'high'" });
        return;
      }
      input.priority = req.body.priority;
    }

    if (req.body.assignee !== undefined) {
      if (typeof req.body.assignee !== "string") {
        res.status(400).json({ error: "assignee must be a string" });
        return;
      }
      input.assignee = req.body.assignee.trim();
    }

    if (req.body.status !== undefined) {
      if (!isValidStatus(req.body.status)) {
        res
          .status(400)
          .json({ error: "status must be 'Backlog', 'Todo', 'In Progress', or 'Done'" });
        return;
      }
      input.status = req.body.status;
    }

    if (req.body.position !== undefined) {
      if (typeof req.body.position !== "number" || !Number.isFinite(req.body.position)) {
        res.status(400).json({ error: "position must be a finite number" });
        return;
      }
      input.position = req.body.position;
    }

    const updated = store.updateTask(id, input);
    if (!updated) {
      res.status(404).json({ error: "Task not found" });
      return;
    }

    sse.broadcast("task:updated", updated);
    res.json(updated);
  });

  router.delete("/tasks/:id", simulateFailMiddleware, (req, res) => {
    const id = getParamId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Task id is required" });
      return;
    }

    const deleted = store.deleteTask(id);
    if (!deleted) {
      res.status(404).json({ error: "Task not found" });
      return;
    }

    sse.broadcast("task:deleted", { id, deletedAt: new Date().toISOString() });
    res.json({ id });
  });

  return router;
}
