import type { ColumnStatus, Task } from "../types.ts";

export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.position !== b.position) {
      return a.position - b.position;
    }
    if (a.updatedAt !== b.updatedAt) {
      return a.updatedAt.localeCompare(b.updatedAt);
    }
    return a.id.localeCompare(b.id);
  });
}

export function getColumnTasks(tasks: readonly Task[], status: ColumnStatus): Task[] {
  return sortTasks(tasks.filter((task) => task.status === status));
}

/**
 * Computes a fractional position for a dropped task given the destination column's
 * tasks (excluding the dragged task itself, sorted ascending by position) and target index.
 */
export function computeDropPosition(
  destTasksExcludingActive: readonly Task[],
  targetIndex: number,
): number {
  const count = destTasksExcludingActive.length;
  if (count === 0) {
    return 1000;
  }

  if (targetIndex <= 0) {
    const first = destTasksExcludingActive[0]!.position;
    return first > 0 ? first / 2 : first - 1000;
  }

  if (targetIndex >= count) {
    const last = destTasksExcludingActive[count - 1]!.position;
    return last + 1000;
  }

  const prev = destTasksExcludingActive[targetIndex - 1]!.position;
  const next = destTasksExcludingActive[targetIndex]!.position;
  return (prev + next) / 2;
}
