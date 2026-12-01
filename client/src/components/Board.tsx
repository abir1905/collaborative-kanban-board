import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useRef, useState } from "react";
import { COLUMNS, type ColumnStatus, type Task } from "../types";
import { computeDropPosition, getColumnTasks, sortTasks } from "../utils/position";
import { Column } from "./Column";
import { TaskCard } from "./TaskCard";

type BoardProps = {
  allTasks: Task[];
  visibleTasks: Task[];
  isFiltered: boolean;
  onSetTasks: (updater: (prev: Task[]) => Task[]) => void;
  onMoveTask: (
    id: string,
    status: ColumnStatus,
    position: number,
    preDragSnapshot: Task[],
  ) => Promise<boolean>;
  onSelectTask: (task: Task) => void;
  onAddTask: (status: ColumnStatus) => void;
};

function isColumnStatus(value: string): value is ColumnStatus {
  return (COLUMNS as readonly string[]).includes(value);
}

export function Board({
  allTasks,
  visibleTasks,
  isFiltered,
  onSetTasks,
  onMoveTask,
  onSelectTask,
  onAddTask,
}: BoardProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const dragSnapshotRef = useRef<Task[] | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const activeTask = activeTaskId
    ? allTasks.find((t) => t.id === activeTaskId) ?? null
    : null;

  function handleDragStart(event: DragStartEvent): void {
    if (isFiltered) {
      return;
    }
    const id = String(event.active.id);
    dragSnapshotRef.current = allTasks;
    setActiveTaskId(id);
  }

  function handleDragOver(event: DragOverEvent): void {
    if (isFiltered) {
      return;
    }

    const { active, over } = event;
    if (!over) {
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) {
      return;
    }

    onSetTasks((prev) => {
      const dragged = prev.find((t) => t.id === activeId);
      if (!dragged) {
        return prev;
      }

      let destStatus: ColumnStatus | null = null;
      if (isColumnStatus(overId)) {
        destStatus = overId;
      } else {
        const overTask = prev.find((t) => t.id === overId);
        if (overTask) {
          destStatus = overTask.status;
        }
      }

      if (!destStatus || dragged.status === destStatus) {
        return prev;
      }

      const destWithoutActive = getColumnTasks(prev, destStatus).filter(
        (t) => t.id !== activeId,
      );

      let targetIndex = destWithoutActive.length;
      if (!isColumnStatus(overId)) {
        const overIdx = destWithoutActive.findIndex((t) => t.id === overId);
        if (overIdx >= 0) {
          targetIndex = overIdx;
        }
      }

      const previewPosition = computeDropPosition(destWithoutActive, targetIndex);

      return sortTasks(
        prev.map((t) =>
          t.id === activeId
            ? { ...t, status: destStatus, position: previewPosition }
            : t,
        ),
      );
    });
  }

  function handleDragEnd(event: DragEndEvent): void {
    const snapshot = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    setActiveTaskId(null);

    if (!snapshot) {
      return;
    }

    const { active, over } = event;
    if (!over || isFiltered) {
      onSetTasks(() => snapshot);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);

    const origTask = snapshot.find((t) => t.id === activeId);
    if (!origTask) {
      onSetTasks(() => snapshot);
      return;
    }

    let destStatus: ColumnStatus | null = null;
    if (isColumnStatus(overId)) {
      destStatus = overId;
    } else {
      const overTask = allTasks.find((t) => t.id === overId);
      if (overTask) {
        destStatus = overTask.status;
      }
    }

    if (!destStatus) {
      onSetTasks(() => snapshot);
      return;
    }

    const currentColumnTasks = getColumnTasks(allTasks, destStatus);
    const destWithoutActive = currentColumnTasks.filter((t) => t.id !== activeId);

    let targetIndex = destWithoutActive.length;
    if (!isColumnStatus(overId)) {
      if (overId === activeId) {
        const currentIdx = currentColumnTasks.findIndex((t) => t.id === activeId);
        if (currentIdx >= 0) {
          targetIndex = currentIdx;
        }
      } else {
        const currentActiveIdx = currentColumnTasks.findIndex(
          (t) => t.id === activeId,
        );
        const currentOverIdx = currentColumnTasks.findIndex((t) => t.id === overId);
        const overIdxInWithout = destWithoutActive.findIndex(
          (t) => t.id === overId,
        );

        if (overIdxInWithout >= 0) {
          if (currentActiveIdx !== -1 && currentActiveIdx < currentOverIdx) {
            targetIndex = overIdxInWithout + 1;
          } else {
            targetIndex = overIdxInWithout;
          }
        }
      }
    }

    const origColumnTasks = getColumnTasks(snapshot, origTask.status);
    const origIndex = origColumnTasks.findIndex((t) => t.id === activeId);

    if (origTask.status === destStatus && origIndex === targetIndex) {
      onSetTasks(() => snapshot);
      return;
    }

    const nextPosition = computeDropPosition(destWithoutActive, targetIndex);
    void onMoveTask(activeId, destStatus, nextPosition, snapshot);
  }

  function handleDragCancel(): void {
    const snapshot = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    setActiveTaskId(null);
    if (snapshot) {
      onSetTasks(() => snapshot);
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={getColumnTasks(visibleTasks, status)}
            dragDisabled={isFiltered}
            onSelectTask={onSelectTask}
            onAddTask={onAddTask}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? (
          <TaskCard
            task={activeTask}
            dragDisabled={false}
            isOverlay
            onSelect={() => undefined}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
