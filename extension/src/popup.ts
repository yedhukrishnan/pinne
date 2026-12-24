import type { SaveMessage, SaveResult } from "./shared";

const status = document.querySelector<HTMLElement>("#status")!;
const waitingLine = document.querySelector<HTMLElement>("#waiting")!;

document.querySelector("#options")!.addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
  window.close();
});

// Opening the popup is the save action. The service worker does the work, so
// closing the popup early does not stop it.
async function start(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const message: SaveMessage = { type: "save", tabId: tab?.id ?? -1, url: tab?.url ?? "" };
  const result: SaveResult = await chrome.runtime.sendMessage(message);
  status.textContent = result.message;
  if (result.waiting) {
    waitingLine.textContent = `${result.waiting} waiting to be sent`;
    waitingLine.hidden = false;
  }
  if (result.state === "saved") setTimeout(() => window.close(), 1500);
}

start().catch(() => {
  status.textContent = "Something went wrong. Please try again.";
});
