import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Task } from "../src/types.ts";
import { filterTasks, hasActiveFilters, readFiltersFromUrl } from "../src/utils/filters.ts";
import { computeDropPosition, sortTasks } from "../src/utils/position.ts";

function makeTask(overrides: Partial<Task> & Pick<Task, "id" | "title">): Task {
  return {
    description: "",
    priority: "medium",
    assignee: "Alice",
    status: "Todo",
    position: 1000,
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Fractional positioning math", () => {
  it("returns 1000 when dropping into an empty column", () => {
    assert.equal(computeDropPosition([], 0), 1000);
  });

  it("halves first position when dropping at top", () => {
    const tasks = [
      makeTask({ id: "1", title: "A", position: 1000 }),
      makeTask({ id: "2", title: "B", position: 2000 }),
    ];
    assert.equal(computeDropPosition(tasks, 0), 500);
  });

  it("adds 1000 to last position when dropping at bottom", () => {
    const tasks = [
      makeTask({ id: "1", title: "A", position: 1000 }),
      makeTask({ id: "2", title: "B", position: 2000 }),
    ];
    assert.equal(computeDropPosition(tasks, 2), 3000);
  });

  it("computes midpoint when dropping between two tasks", () => {
    const tasks = [
      makeTask({ id: "1", title: "A", position: 1000 }),
      makeTask({ id: "2", title: "B", position: 2000 }),
    ];
    assert.equal(computeDropPosition(tasks, 1), 1500);
  });

  it("sorts tasks deterministically by position then updatedAt", () => {
    const sorted = sortTasks([
      makeTask({ id: "b", title: "Second", position: 2000 }),
      makeTask({ id: "a", title: "First", position: 500 }),
      makeTask({ id: "c", title: "Mid", position: 1250 }),
    ]);
    assert.deepEqual(
      sorted.map((t) => t.id),
      ["a", "c", "b"],
    );
  });
});

describe("Combined filters and URL parsing", () => {
  const sampleTasks: Task[] = [
    makeTask({ id: "1", title: "Build OAuth flow", priority: "high", assignee: "Alice" }),
    makeTask({ id: "2", title: "Build toast UI", priority: "medium", assignee: "Bob" }),
    makeTask({ id: "3", title: "Write OAuth tests", priority: "high", assignee: "Bob" }),
  ];

  it("applies q, priority, and assignee together", () => {
    const result = filterTasks(sampleTasks, {
      q: "oauth",
      priority: "high",
      assignee: "Bob",
    });
    assert.deepEqual(
      result.map((t) => t.id),
      ["3"],
    );
  });

  it("parses valid URL query parameters and ignores invalid priority", () => {
    const parsed = readFiltersFromUrl("?q=auth&priority=high&assignee=Alice");
    assert.deepEqual(parsed, { q: "auth", priority: "high", assignee: "Alice" });
    assert.equal(hasActiveFilters(parsed), true);

    const invalidPriority = readFiltersFromUrl("?priority=urgent");
    assert.deepEqual(invalidPriority, { q: "", priority: "", assignee: "" });
    assert.equal(hasActiveFilters(invalidPriority), false);
  });
});
