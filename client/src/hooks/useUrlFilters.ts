import { useCallback, useEffect, useState } from "react";
import type { FilterState, Priority } from "../types";
import {
  hasActiveFilters,
  readFiltersFromUrl,
  writeFiltersToUrl,
} from "../utils/filters";

export function useUrlFilters() {
  const [filters, setFilters] = useState<FilterState>(() => readFiltersFromUrl());

  useEffect(() => {
    writeFiltersToUrl(filters);
  }, [filters]);

  const setQuery = useCallback((q: string) => {
    setFilters((prev) => ({ ...prev, q }));
  }, []);

  const setPriority = useCallback((priority: "" | Priority) => {
    setFilters((prev) => ({ ...prev, priority }));
  }, []);

  const setAssignee = useCallback((assignee: string) => {
    setFilters((prev) => ({ ...prev, assignee }));
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({ q: "", priority: "", assignee: "" });
  }, []);

  return {
    filters,
    isFiltered: hasActiveFilters(filters),
    setQuery,
    setPriority,
    setAssignee,
    clearFilters,
  };
}
