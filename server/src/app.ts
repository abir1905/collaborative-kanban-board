import cors from "cors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { createTaskStore, type TaskStore } from "./db";
import { createBoardRouter } from "./routes/board";
import { createSseHub, type SseHub } from "./sse";

export type AppContext = {
  app: Express;
  store: TaskStore;
  sse: SseHub;
  close: () => void;
};

export type CreateAppOptions = {
  dbPath?: string | undefined;
  seedIfEmpty?: boolean | undefined;
};

/**
 * Builds the Express application with SQLite persistence and SSE broadcasting.
 */
export function createApp(options: CreateAppOptions = {}): AppContext {
  const store = createTaskStore(options.dbPath);
  if (options.seedIfEmpty !== false) {
    store.seedIfEmpty();
  }

  const sse = createSseHub();
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api", createBoardRouter(store, sse));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && "status" in err) {
      res.status(400).json({ error: "Invalid JSON payload" });
      return;
    }
    console.error("Unhandled server error:", err);
    res.status(500).json({ error: "Internal server error" });
  });

  function close(): void {
    sse.closeAll();
    store.close();
  }

  return { app, store, sse, close };
}
