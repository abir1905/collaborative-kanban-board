import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, User } from "lucide-react";
import type { Priority, Task } from "../types";

type TaskCardProps = {
  task: Task;
  dragDisabled: boolean;
  isOverlay?: boolean;
  onSelect: (task: Task) => void;
};

const PRIORITY_STYLES: Record<Priority, string> = {
  high: "bg-rose-50 text-rose-700 ring-rose-200",
  medium: "bg-amber-50 text-amber-700 ring-amber-200",
  low: "bg-sky-50 text-sky-700 ring-sky-200",
};

export function TaskCard({
  task,
  dragDisabled,
  isOverlay = false,
  onSelect,
}: TaskCardProps) {
  const isTemp = task.id.startsWith("temp-");
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: dragDisabled || isTemp || isOverlay,
  });

  const style = isOverlay
    ? undefined
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  return (
    <article
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay || dragDisabled || isTemp ? {} : listeners)}
      onClick={() => {
        if (!isDragging && !isTemp) {
          onSelect(task);
        }
      }}
      className={`group rounded-xl border bg-white p-3.5 shadow-xs transition select-none ${
        isDragging
          ? "border-indigo-300 opacity-40"
          : isOverlay
            ? "cursor-grabbing border-indigo-400 shadow-lg ring-2 ring-indigo-500/20"
            : dragDisabled || isTemp
              ? "cursor-pointer border-slate-200 hover:border-slate-300 hover:shadow-sm"
              : "cursor-grab border-slate-200 hover:border-indigo-300 hover:shadow-sm active:cursor-grabbing"
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ${
            PRIORITY_STYLES[task.priority]
          }`}
        >
          {task.priority}
        </span>

        {!dragDisabled && !isTemp && (
          <GripVertical className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-slate-500" />
        )}
      </div>

      <h3 className="text-sm font-semibold leading-snug text-slate-900">
        {task.title}
      </h3>

      {task.description && (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
          {task.description}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
          <User className="h-3 w-3 text-slate-400" />
          {task.assignee || "Unassigned"}
        </span>

        {isTemp && (
          <span className="text-[11px] font-medium text-indigo-500">
            Saving...
          </span>
        )}
      </div>
    </article>
  );
}
