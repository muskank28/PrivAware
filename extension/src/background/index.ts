// MV3 service workers can be killed and restarted by Chrome at any time,
// so this file must not rely on in-memory state.

import { getRiskColor } from "../utils/risk";

function badgeLetter(score: number): string {
  if (score <= 35) return "L";
  if (score <= 65) return "M";
  return "H";
}

// Popup sends this right after it gets a scan result.
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "SET_BADGE" || typeof message.tabId !== "number") return;
  const { tabId, score } = message;

  // -1 = no score available. Don't show a risk colour for that.
  if (typeof score !== "number" || score < 0) {
    chrome.action.setBadgeBackgroundColor({ tabId, color: "#9CA3AF" });
    chrome.action.setBadgeText({ tabId, text: "?" });
    return;
  }

  const risk = getRiskColor(score);
  chrome.action.setBadgeBackgroundColor({ tabId, color: risk.stroke });
  chrome.action.setBadgeText({ tabId, text: badgeLetter(score) });
});

// When a tab starts navigating, clear only THAT tab's badge so a stale
// colour from the previous site never lingers. Doesn't trigger a scan.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    chrome.action.setBadgeText({ tabId, text: "" });
  }
});

export {};