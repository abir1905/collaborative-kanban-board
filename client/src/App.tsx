import { useMemo, useState } from "react";
import { Board } from "./components/Board";
import { TaskModal } from "./components/TaskModal";
import { ToastContainer } from "./components/ToastContainer";
import { Toolbar } from "./components/Toolbar";
import { useBoardSync } from "./hooks/useBoardSync";
import { useToasts } from "./hooks/useToasts";
import { useUrlFilters } from "./hooks/useUrlFilters";
import type { ColumnStatus, Task } from "./types";
import { filterTasks } from "./utils/filters";

export function App() {
  const [simulateFail, setSimulateFail] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [createInitialStatus, setCreateInitialStatus] =
    useState<ColumnStatus>("Backlog");

  const { toasts, addToast, dismissToast } = useToasts();
  const {
    filters,
    isFiltered,
    setQuery,
    setPriority,
    setAssignee,
    clearFilters,
  } = useUrlFilters();

  const {
    tasks,
    setTasks,
    loading,
    loadError,
    connectionState,
    editingTaskId,
    setEditingTaskId,
    remoteConflict,
    applyRemoteUpdateToBoard,
    reloadBoard,
    createTask,
    updateTask,
    moveTask,
    deleteTask,
  } = useBoardSync({ simulateFail, addToast });

  const assignees = useMemo(() => {
    const unique = new Set<string>();
    for (const task of tasks) {
      if (task.assignee.trim()) {
        unique.add(task.assignee.trim());
      }
    }
    if (filters.assignee.trim()) {
      unique.add(filters.assignee.trim());
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [filters.assignee, tasks]);

  const visibleTasks = useMemo(
    () => filterTasks(tasks, filters),
    [filters, tasks],
  );

  const editingTask: Task | null = useMemo(() => {
    if (!editingTaskId) {
      return null;
    }
    return tasks.find((t) => t.id === editingTaskId) ?? null;
  }, [editingTaskId, tasks]);

  function openCreateModal(status: ColumnStatus = "Backlog"): void {
    setEditingTaskId(null);
    setCreateInitialStatus(status);
    setModalMode("create");
  }

  function openEditModal(task: Task): void {
    setEditingTaskId(task.id);
    setModalMode("edit");
  }

  function closeModal(): void {
    setModalMode(null);
    setEditingTaskId(null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <Toolbar
        filters={filters}
        isFiltered={isFiltered}
        assignees={assignees}
        connectionState={connectionState}
        simulateFail={simulateFail}
        onQueryChange={setQuery}
        onPriorityChange={setPriority}
        onAssigneeChange={setAssignee}
        onClearFilters={clearFilters}
        onToggleSimulateFail={() => setSimulateFail((v) => !v)}
        onNewTask={() => openCreateModal("Backlog")}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white/70 p-4"
              />
            ))}
          </div>
        ) : loadError && tasks.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs">
            <p className="text-sm font-semibold text-rose-700">
              Could not load board
            </p>
            <p className="mt-1 text-xs text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={() => void reloadBoard()}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Retry
            </button>
          </div>
        ) : (
          <Board
            allTasks={tasks}
            visibleTasks={visibleTasks}
            isFiltered={isFiltered}
            onSetTasks={setTasks}
            onMoveTask={moveTask}
            onSelectTask={openEditModal}
            onAddTask={openCreateModal}
          />
        )}
      </main>

      <TaskModal
        isOpen={modalMode !== null}
        mode={modalMode ?? "create"}
        initialStatus={createInitialStatus}
        task={editingTask}
        assignees={assignees}
        remoteConflict={remoteConflict}
        onClose={closeModal}
        onCreate={createTask}
        onUpdate={updateTask}
        onDelete={deleteTask}
        onApplyRemoteUpdate={applyRemoteUpdateToBoard}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
