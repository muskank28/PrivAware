import type { ScanResult } from "../data/mockScans";

// Change this once Rafia gives you the real backend address
const API_BASE_URL = "http://localhost:8000";

export async function fetchScan(url: string): Promise<ScanResult> {
  const response = await fetch(`${API_BASE_URL}/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("Scan limit reached. Please try again later.");
    }
    let message = "Something went wrong while scanning. Please try again.";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      /* keep the default message */
    }
    throw new Error(message);
  }

  return response.json();
}