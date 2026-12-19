"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { JobStatus, JobView } from "@/lib/jobs";

/**
 * Urmărește o operație pornită cu `startJob` pe server.
 * Id-ul se ține în sessionStorage sub `storageKey`, deci dacă utilizatorul pleacă pe alt tab
 * și revine, vede în continuare progresul sau rezultatul.
 *
 *   const job = useBackgroundJob<{ count: number }>("ai.daily-insights", { onDone: () => router.refresh() });
 *   <form action={async () => job.track(await refreshAction())}>
 */
export function useBackgroundJob<R>(
  storageKey: string,
  opts: { onDone?: (result: R) => void; intervalMs?: number } = {},
) {
  const key = `bg-job:${storageKey}`;
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | "idle">("idle");
  const [result, setResult] = useState<R | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onDone = useRef(opts.onDone);
  useEffect(() => {
    onDone.current = opts.onDone;
  });

  // La montare: reia urmărirea unei operații pornite înainte de navigare.
  useEffect(() => {
    const saved = sessionStorage.getItem(key);
    if (saved) {
      // sessionStorage există doar în browser, deci îl citim după montare.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setJobId(saved);
      setStatus("running");
    }
  }, [key]);

  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/jobs/${jobId}`, { cache: "no-store" });
        if (res.status === 404) {
          sessionStorage.removeItem(key);
          setJobId(null);
          setStatus("idle");
          return;
        }
        const job = (await res.json()) as JobView<R>;
        if (stopped) return;
        if (job.status === "running") {
          timer = setTimeout(poll, opts.intervalMs ?? 1500);
          return;
        }
        sessionStorage.removeItem(key);
        setJobId(null);
        setStatus(job.status);
        setResult(job.result);
        setError(job.error);
        if (job.status === "done" && job.result !== null) onDone.current?.(job.result);
      } catch {
        if (!stopped) timer = setTimeout(poll, 3000);
      }
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [jobId, key, opts.intervalMs]);

  const track = useCallback(
    (id: string | null | undefined) => {
      if (!id) return;
      sessionStorage.setItem(key, id);
      setResult(null);
      setError(null);
      setStatus("running");
      setJobId(id);
    },
    [key],
  );

  return { status, running: status === "running", result, error, track };
}
