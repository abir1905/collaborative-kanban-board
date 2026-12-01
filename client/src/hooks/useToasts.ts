import { useCallback, useRef, useState } from "react";
import type { ToastMessage } from "../types";

const TOAST_TTL_MS = 5000;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { ...toast, id }]);

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, TOAST_TTL_MS);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  return { toasts, addToast, dismissToast };
}
