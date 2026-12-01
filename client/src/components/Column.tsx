import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import type { ColumnStatus, Task } from "../types";
import { TaskCard } from "./TaskCard";

type ColumnProps = {
  status: ColumnStatus;
  tasks: Task[];
  dragDisabled: boolean;
  onSelectTask: (task: Task) => void;
  onAddTask: (status: ColumnStatus) => void;
};

const COLUMN_ACCENTS: Record<ColumnStatus, string> = {
  Backlog: "bg-slate-400",
  Todo: "bg-sky-500",
  "In Progress": "bg-amber-500",
  Done: "bg-emerald-500",
};

export function Column({
  status,
  tasks,
  dragDisabled,
  onSelectTask,
  onAddTask,
}: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
  });

  return (
    <section
      className={`flex min-h-[420px] flex-col rounded-2xl border bg-slate-50/90 transition ${
        isOver
          ? "border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-500/20"
          : "border-slate-200/90"
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${COLUMN_ACCENTS[status]}`} />
          <h2 className="text-sm font-semibold text-slate-800">{status}</h2>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-600">
            {tasks.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAddTask(status)}
          title={`Add task to ${status}`}
          aria-label={`Add task to ${status}`}
          className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div ref={setNodeRef} className="flex flex-1 flex-col gap-2.5 p-3">
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
              {dragDisabled ? "No matching tasks" : "Drop a task here"}
            </div>
          ) : (
            tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                dragDisabled={dragDisabled}
                onSelect={onSelectTask}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}
