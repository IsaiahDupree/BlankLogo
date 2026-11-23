"use client";

import { useEffect, useRef } from "react";

/** Schedule only while visible; wait for each request before starting the next. */
export function startVisiblePolling(
  task: () => Promise<void>,
  intervalMs: number,
  immediate: boolean,
  visibility: Document = document,
): () => void {
  let stopped = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const schedule = () => {
    if (!stopped && visibility.visibilityState === "visible" && timer === undefined) {
      timer = setTimeout(() => { timer = undefined; void run(); }, intervalMs);
    }
  };
  const run = async () => {
    if (stopped || visibility.visibilityState !== "visible" || running) return;
    running = true;
    try {
      await task();
    } catch (error) {
      console.error("Background refresh failed:", error);
    } finally {
      running = false;
      schedule();
    }
  };
  const onVisibility = () => {
    clearTimer();
    if (visibility.visibilityState === "visible") void run();
  };
  visibility.addEventListener("visibilitychange", onVisibility);
  if (immediate) void run(); else schedule();
  return () => {
    stopped = true;
    clearTimer();
    visibility.removeEventListener("visibilitychange", onVisibility);
  };
}

export function useVisiblePolling(
  task: () => Promise<void>, enabled: boolean, intervalMs: number, immediate = true, restartKey?: string | null,
) {
  const latestTask = useRef(task);
  latestTask.current = task;
  useEffect(() => {
    if (!enabled) return;
    return startVisiblePolling(() => latestTask.current(), intervalMs, immediate);
  }, [enabled, intervalMs, immediate, restartKey]);
}
