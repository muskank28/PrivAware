import type { ScanResult } from "../types/scan";

const API_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://localhost:8000";

const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_MS = 120_000; // give up after 2 minutes

interface ScanStatus {
  status: "scanning" | "done" | "failed";
  result?: ScanResult | null;
  error?: string | null;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

async function readStatus(res: Response): Promise<ScanStatus> {
  if (res.status === 429) {
    throw new Error("Scan limit reached (10 per hour). Please try again later.");
  }
  if (!res.ok) {
    let detail = "Something went wrong. Please try again.";
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      /* keep default message */
    }
    throw new Error(detail);
  }
  return res.json();
}

export async function getPrivacyScan(
  url: string,
  signal?: AbortSignal
): Promise<ScanResult> {
  // Step 1: ask the backend to start (or return the cached result)
  const startRes = await fetch(`${API_BASE}/scan_summary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  });
  let status = await readStatus(startRes);

  // Step 2: poll until it's done
  const deadline = Date.now() + MAX_WAIT_MS;
  while (status.status === "scanning") {
    if (Date.now() > deadline) {
      throw new Error("This scan is taking too long. Please try again in a minute.");
    }
    await sleep(POLL_INTERVAL_MS, signal);
    const pollRes = await fetch(
      `${API_BASE}/scan_summary?url=${encodeURIComponent(url)}`,
      { signal }
    );
    status = await readStatus(pollRes);
  }

  if (status.status === "failed" || !status.result) {
    throw new Error(status.error ?? "Scan failed. Please try again.");
  }
  return status.result;
}