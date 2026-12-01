import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

type Task = {
  id: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  assignee: string;
  status: "Backlog" | "Todo" | "In Progress" | "Done";
  position: number;
  updatedAt: string;
};

type SseMessage = {
  event: string;
  data: unknown;
};

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close();
        reject(new Error("Could not determine free port"));
        return;
      }
      const { port } = addr;
      srv.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

async function waitForServer(baseUrl: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        return;
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Server did not become ready within ${timeoutMs}ms`);
}

class SseTestClient {
  controller = new AbortController();
  queue: SseMessage[] = [];
  waiters: Array<(msg: SseMessage) => void> = [];
  readLoopPromise: Promise<void> | null = null;

  async connect(url: string): Promise<void> {
    const res = await fetch(url, {
      headers: { Accept: "text/event-stream" },
      signal: this.controller.signal,
    });
    assert.equal(res.status, 200);
    assert.ok(res.body, "SSE response body must exist");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    this.readLoopPromise = (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const rawFrame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            this.handleFrame(rawFrame);
            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch (err) {
        if (!this.controller.signal.aborted) {
          throw err;
        }
      }
    })();

    const connected = await this.nextEvent("connected");
    assert.deepEqual(connected.data, { ok: true });
  }

  handleFrame(rawFrame: string): void {
    const lines = rawFrame.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (!line || line.startsWith(":")) {
        continue;
      }
      if (line.startsWith("event:")) {
        eventName = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trim());
      }
    }

    if (dataLines.length === 0) {
      return;
    }

    const msg: SseMessage = {
      event: eventName,
      data: JSON.parse(dataLines.join("\n")) as unknown,
    };

    const waiter = this.waiters.shift();
    if (waiter) {
      waiter(msg);
    } else {
      this.queue.push(msg);
    }
  }

  async nextEvent(expectedEvent?: string, timeoutMs = 5_000): Promise<SseMessage> {
    const deadline = Date.now() + timeoutMs;

    while (true) {
      const queued = this.queue.shift();
      if (queued) {
        if (!expectedEvent || queued.event === expectedEvent) {
          return queued;
        }
        continue;
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error(`Timed out waiting for SSE event ${expectedEvent ?? "<any>"}`);
      }

      const msg = await new Promise<SseMessage>((resolve, reject) => {
        const timer = setTimeout(() => {
          const idx = this.waiters.indexOf(onMsg);
          if (idx >= 0) this.waiters.splice(idx, 1);
          reject(new Error(`Timed out waiting for SSE event ${expectedEvent ?? "<any>"}`));
        }, remaining);

        const onMsg = (incoming: SseMessage): void => {
          clearTimeout(timer);
          resolve(incoming);
        };

        this.waiters.push(onMsg);
      });

      if (!expectedEvent || msg.event === expectedEvent) {
        return msg;
      }
    }
  }

  expectNoEvents(waitMs = 200): Promise<void> {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (this.queue.length > 0) {
          reject(new Error(`Unexpected SSE events received: ${JSON.stringify(this.queue)}`));
        } else {
          resolve();
        }
      }, waitMs);
    });
  }

  async close(): Promise<void> {
    this.controller.abort();
    await this.readLoopPromise?.catch(() => undefined);
  }
}

describe("Kanban Server Integration Tests", () => {
  let serverProc: ChildProcess | null = null;
  let baseUrl = "";
  let tempDir = "";
  let dbPath = "";

  before(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanban-server-test-"));
    dbPath = path.join(tempDir, "test.sqlite");

    const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
    serverProc = spawn(process.execPath, [tsxCli, "src/index.ts"], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        DB_PATH: dbPath,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderr = "";
    serverProc.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });

    try {
      await waitForServer(baseUrl);
    } catch (err) {
      throw new Error(`${String(err)}\nServer stderr:\n${stderr}`);
    }
  });

  after(async () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 2_000);
        serverProc?.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("GET /api/board returns 4 ordered columns and 8 seeded tasks", async () => {
    const res = await fetch(`${baseUrl}/api/board`);
    assert.equal(res.status, 200);

    const body = (await res.json()) as { columns: string[]; tasks: Task[] };
    assert.deepEqual(body.columns, ["Backlog", "Todo", "In Progress", "Done"]);
    assert.equal(body.tasks.length, 8);

    const counts = new Map<string, number>();
    for (const task of body.tasks) {
      counts.set(task.status, (counts.get(task.status) ?? 0) + 1);
      assert.equal(typeof task.id, "string");
      assert.equal(typeof task.position, "number");
      assert.ok(!Number.isNaN(Date.parse(task.updatedAt)));
    }
    assert.equal(counts.get("Backlog"), 2);
    assert.equal(counts.get("Todo"), 2);
    assert.equal(counts.get("In Progress"), 2);
    assert.equal(counts.get("Done"), 2);
  });

  it("supports full CRUD lifecycle and streams SSE task:created, task:updated, task:deleted", async () => {
    const sse = new SseTestClient();
    await sse.connect(`${baseUrl}/api/events`);

    try {
      // 1. Create task
      const createRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Integration test task",
          description: "Verify create + SSE",
          priority: "high",
          assignee: "Alice",
          status: "Todo",
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as Task;
      assert.equal(created.title, "Integration test task");
      assert.equal(created.status, "Todo");
      assert.equal(created.position, 3000);

      const createdEvt = await sse.nextEvent("task:created");
      assert.deepEqual(createdEvt.data, created);

      // 2. Update task (simulating fractional drag reorder)
      const patchRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "In Progress",
          position: 1500,
          priority: "medium",
        }),
      });
      assert.equal(patchRes.status, 200);
      const updated = (await patchRes.json()) as Task;
      assert.equal(updated.status, "In Progress");
      assert.equal(updated.position, 1500);
      assert.equal(updated.priority, "medium");
      assert.ok(updated.updatedAt >= created.updatedAt);

      const updatedEvt = await sse.nextEvent("task:updated");
      assert.deepEqual(updatedEvt.data, updated);

      // 3. Delete task
      const deleteRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: "DELETE",
      });
      assert.equal(deleteRes.status, 200);
      const deletedBody = (await deleteRes.json()) as { id: string };
      assert.equal(deletedBody.id, created.id);

      const deletedEvt = await sse.nextEvent("task:deleted");
      assert.equal((deletedEvt.data as { id: string }).id, created.id);

      // 4. Confirm deleted task returns 404 on subsequent PATCH
      const missingRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Should not exist" }),
      });
      assert.equal(missingRes.status, 404);
    } finally {
      await sse.close();
    }
  });

  it("returns HTTP 500 on ?fail=true and x-simulate-fail: true without mutating DB or broadcasting SSE", async () => {
    const beforeRes = await fetch(`${baseUrl}/api/board`);
    const beforeBoard = (await beforeRes.json()) as { tasks: Task[] };
    const sampleTask = beforeBoard.tasks[0];
    assert.ok(sampleTask, "Expected at least one seeded task");

    const sse = new SseTestClient();
    await sse.connect(`${baseUrl}/api/events`);

    try {
      // POST with ?fail=true
      const failPost = await fetch(`${baseUrl}/api/tasks?fail=true`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Should fail" }),
      });
      assert.equal(failPost.status, 500);

      // PATCH with ?fail=true
      const failPatchQuery = await fetch(
        `${baseUrl}/api/tasks/${sampleTask.id}?fail=true`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Mutated title" }),
        },
      );
      assert.equal(failPatchQuery.status, 500);

      // PATCH with x-simulate-fail: true header
      const failPatchHeader = await fetch(`${baseUrl}/api/tasks/${sampleTask.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-simulate-fail": "true",
        },
        body: JSON.stringify({ status: "Done" }),
      });
      assert.equal(failPatchHeader.status, 500);

      // DELETE with x-simulate-fail: true header
      const failDeleteHeader = await fetch(`${baseUrl}/api/tasks/${sampleTask.id}`, {
        method: "DELETE",
        headers: { "x-simulate-fail": "true" },
      });
      assert.equal(failDeleteHeader.status, 500);

      await sse.expectNoEvents();

      const afterRes = await fetch(`${baseUrl}/api/board`);
      const afterBoard = (await afterRes.json()) as { tasks: Task[] };
      assert.deepEqual(afterBoard.tasks, beforeBoard.tasks);
    } finally {
      await sse.close();
    }
  });
});
