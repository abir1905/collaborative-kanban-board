import type { Request, Response } from "express";
import type { SseEventMap, SseEventName } from "./types";

export type SseHub = {
  addClient: (req: Request, res: Response) => void;
  broadcast: <K extends SseEventName>(event: K, payload: SseEventMap[K]) => void;
  closeAll: () => void;
  clientCount: () => number;
};

const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * Creates a Server-Sent Events (SSE) broadcaster hub that tracks active connections,
 * emits periodic keep-alive comments, and cleans up closed sockets.
 */
export function createSseHub(): SseHub {
  const clients = new Set<Response>();

  const heartbeat = setInterval(() => {
    for (const res of clients) {
      res.write(": ping\n\n");
    }
  }, HEARTBEAT_INTERVAL_MS);

  // Do not prevent Node process shutdown when no requests are active.
  heartbeat.unref();

  function addClient(req: Request, res: Response): void {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    clients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const cleanup = (): void => {
      clients.delete(res);
    };

    req.on("close", cleanup);
    res.on("close", cleanup);
  }

  function broadcast<K extends SseEventName>(event: K, payload: SseEventMap[K]): void {
    const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of clients) {
      res.write(frame);
    }
  }

  function closeAll(): void {
    clearInterval(heartbeat);
    for (const res of clients) {
      res.end();
    }
    clients.clear();
  }

  function clientCount(): number {
    return clients.size;
  }

  return { addClient, broadcast, closeAll, clientCount };
}
