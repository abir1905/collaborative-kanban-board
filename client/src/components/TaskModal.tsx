import { AlertCircle, RefreshCw, Trash2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { RemoteConflict } from "../hooks/useBoardSync";
import {
  COLUMNS,
  PRIORITIES,
  type ColumnStatus,
  type CreateTaskPayload,
  type Priority,
  type Task,
  type UpdateTaskPayload,
} from "../types";

type TaskModalProps = {
  isOpen: boolean;
  mode: "create" | "edit";
  initialStatus: ColumnStatus;
  task: Task | null;
  assignees: string[];
  remoteConflict: RemoteConflict;
  onClose: () => void;
  onCreate: (payload: CreateTaskPayload) => Promise<Task | null>;
  onUpdate: (id: string, payload: UpdateTaskPayload) => Promise<Task | null>;
  onDelete: (id: string) => Promise<boolean>;
  onApplyRemoteUpdate: (remoteTask: Task) => void;
};

export function TaskModal({
  isOpen,
  mode,
  initialStatus,
  task,
  assignees,
  remoteConflict,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  onApplyRemoteUpdate,
}: TaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState<ColumnStatus>(initialStatus);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setValidationError(null);
    setConfirmDelete(false);
    setSubmitting(false);

    if (mode === "edit" && task) {
      setTitle(task.title);
      setDescription(task.description);
      setPriority(task.priority);
      setAssignee(task.assignee);
      setStatus(task.status);
    } else {
      setTitle("");
      setDescription("");
      setPriority("medium");
      setAssignee("");
      setStatus(initialStatus);
    }
  }, [initialStatus, isOpen, mode, task]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError("Title is required.");
      return;
    }

    setValidationError(null);
    setSubmitting(true);

    if (mode === "create") {
      onClose();
      await onCreate({
        title: trimmedTitle,
        description,
        priority,
        assignee: assignee.trim(),
        status,
      });
      return;
    }

    if (task) {
      const id = task.id;
      onClose();
      await onUpdate(id, {
        title: trimmedTitle,
        description,
        priority,
        assignee: assignee.trim(),
        status,
      });
    }
  }

  async function handleDelete(): Promise<void> {
    if (!task) {
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const id = task.id;
    onClose();
    await onDelete(id);
  }

  function handleLoadRemote(remoteTask: Task): void {
    setTitle(remoteTask.title);
    setDescription(remoteTask.description);
    setPriority(remoteTask.priority);
    setAssignee(remoteTask.assignee);
    setStatus(remoteTask.status);
    onApplyRemoteUpdate(remoteTask);
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2
            id="task-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            {mode === "create" ? "Create Task" : "Task Details"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {remoteConflict?.type === "updated" && (
          <div className="mx-5 mt-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Updated by another user while you are editing
                </p>
                <p className="mt-0.5 text-amber-800">
                  Your local edits are protected. Save to overwrite or load the
                  latest changes.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleLoadRemote(remoteConflict.task)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
            >
              <RefreshCw className="h-3 w-3" />
              Load latest
            </button>
          </div>
        )}

        {remoteConflict?.type === "deleted" && (
          <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">
                This task was deleted by another user
              </p>
              <p className="mt-0.5 text-rose-800">
                Your open modal view has been preserved so you do not lose text.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {validationError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {validationError}
            </div>
          )}

          <div>
            <label
              htmlFor="task-title"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Title
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter task title..."
              autoFocus
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="task-description"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Description
            </label>
            <textarea
              id="task-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add acceptance criteria, context, or links..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="task-status"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Status
              </label>
              <select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ColumnStatus)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {COLUMNS.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-priority"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-assignee"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Assignee
              </label>
              <input
                id="task-assignee"
                type="text"
                list="kanban-assignee-suggestions"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="e.g. Alice"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <datalist id="kanban-assignee-suggestions">
                {assignees.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          {mode === "edit" && task && (
            <p className="text-[11px] text-slate-400">
              Last updated: {new Date(task.updatedAt).toLocaleString()}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
            {mode === "edit" && task ? (
              <button
                type="button"
                onClick={handleDelete}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  confirmDelete
                    ? "bg-rose-600 text-white hover:bg-rose-700"
                    : "bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmDelete ? "Confirm Delete" : "Delete Task"}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                {mode === "create" ? "Create Task" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
