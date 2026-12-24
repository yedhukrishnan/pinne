import { capturePage } from "./capture";
import { addCapture, countCaptures, getCapture, listCaptures, removeCapture } from "./queue";
import { callServer, getSettings, type SaveMessage, type SaveResult } from "./shared";

type Outcome = Omit<SaveResult, "waiting">;

const RETRY_ALARM = "retry";
const MAX_BYTES = 4_000_000; // the server's limit
const BADGES: Record<"saving" | Exclude<SaveResult["state"], "waiting">, [string, string]> = {
  saving: ["…", "#666666"],
  saved: ["✓", "#1b7f3b"],
  problem: ["!", "#b35c00"],
  failed: ["✕", "#b3261e"],
  setup: ["!", "#b35c00"],
};

// Pages must not be able to read the token through a content script.
void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

function showBadge(text: string, color: string): void {
  void chrome.action.setBadgeText({ text });
  void chrome.action.setBadgeBackgroundColor({ color });
}

/** Shows how many captures are waiting, and keeps the retry alarm only while there are some. */
async function showWaiting(): Promise<number> {
  const waiting = await countCaptures();
  showBadge(waiting ? String(waiting) : "", "#b35c00");
  if (!waiting) await chrome.alarms.clear(RETRY_ALARM);
  else if (!(await chrome.alarms.get(RETRY_ALARM))) {
    await chrome.alarms.create(RETRY_ALARM, { delayInMinutes: 1, periodInMinutes: 5 });
  }
  return waiting;
}

/** Sends one stored capture, and removes it once the server has given a final answer. */
async function send(id: number): Promise<Outcome> {
  const settings = await getSettings();
  const capture = await getCapture(id);
  if (!capture) return { state: "saved", message: "Saved" }; // another attempt already sent it
  if (!settings) return { state: "waiting", message: "Set up Pinne in the options first" };

  let response: Response;
  try {
    response = await callServer(settings, { method: "POST", body: capture.body });
  } catch {
    return { state: "waiting", message: "Couldn't reach the server. The page is kept here and will be sent later." };
  }

  if (response.ok) {
    const article = await response.json().catch(() => null);
    if (!article?.id) {
      return { state: "waiting", message: "The server gave an unexpected answer. The page is kept here." };
    }
    await removeCapture(id);
    return article.status === "failed"
      ? { state: "problem", message: "Saved, but couldn't extract the article" }
      : { state: "saved", message: "Saved" };
  }
  if (response.status === 400 || response.status === 413) {
    // Sending the same page again cannot work.
    const answer = await response.json().catch(() => null);
    await removeCapture(id);
    return { state: "failed", message: answer?.error ?? "The server refused this page" };
  }
  if (response.status === 401) {
    return { state: "waiting", message: "The server refused the token. The page is kept here. Check the token in the options." };
  }
  return { state: "waiting", message: `The server had a problem (${response.status}). The page is kept here and will be sent later.` };
}

async function sendWaiting(): Promise<void> {
  for (const id of await listCaptures()) {
    if ((await send(id)).state === "waiting") break;
  }
  await showWaiting();
}

async function save({ tabId, url }: SaveMessage): Promise<Outcome> {
  if (!(await getSettings())) {
    return { state: "setup", message: "Add your server address and token in the options first" };
  }
  if (!/^https?:/i.test(url)) {
    return { state: "failed", message: "Only web pages can be saved, not browser pages or local files" };
  }

  let page: Awaited<ReturnType<typeof capturePage>>;
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: capturePage });
    page = injection?.result ?? null;
  } catch {
    return { state: "failed", message: "Chrome doesn't let extensions read this page" };
  }
  if (!page) {
    return { state: "failed", message: "This isn't a web page. PDFs and other files can't be saved." };
  }

  const compressed = new Blob([JSON.stringify(page)]).stream().pipeThrough(new CompressionStream("gzip"));
  const body = await new Response(compressed).blob();
  if (body.size > MAX_BYTES) return { state: "failed", message: "This page is too large to save" };

  // Stored before sending, so the page survives a lost connection or a closed browser.
  return send(await addCapture(body));
}

async function handleSave(message: SaveMessage): Promise<SaveResult> {
  showBadge(...BADGES.saving);
  let outcome: Outcome;
  try {
    outcome = await save(message);
  } catch {
    outcome = { state: "failed", message: "Something went wrong, so the page wasn't saved" };
  }
  const waiting = await showWaiting();
  if (outcome.state !== "waiting") {
    showBadge(...BADGES[outcome.state]);
    setTimeout(() => void showWaiting(), 5000);
  }
  if (outcome.state === "saved" && waiting) void sendWaiting(); // the server is reachable again
  return { ...outcome, waiting };
}

chrome.runtime.onMessage.addListener((message: SaveMessage | { type: "retry" }, _sender, respond) => {
  if (message.type === "save") {
    void handleSave(message).then(respond);
    return true; // the answer comes later
  }
  void sendWaiting();
  return false;
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RETRY_ALARM) void sendWaiting();
});
chrome.runtime.onStartup.addListener(() => void sendWaiting());
chrome.runtime.onInstalled.addListener(() => void sendWaiting());
