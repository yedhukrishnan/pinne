import { callServer, getSettings, originPattern } from "./shared";

const form = document.querySelector<HTMLFormElement>("#form")!;
const server = document.querySelector<HTMLInputElement>("#server")!;
const token = document.querySelector<HTMLInputElement>("#token")!;
const status = document.querySelector<HTMLElement>("#status")!;

const loaded = getSettings().then((settings) => {
  server.value = settings?.server ?? "";
  token.value = settings?.token ?? "";
  return settings;
});

async function saveAndTest(): Promise<string> {
  const address = new URL(server.value.trim());
  if (address.protocol !== "https:" && address.hostname !== "localhost") {
    return "The address must start with https://";
  }
  const settings = { server: address.origin, token: token.value.trim() };

  // Must be the first thing awaited, because Chrome only allows it right after a click.
  const allowed = await chrome.permissions.request({ origins: [originPattern(settings.server)] });
  if (!allowed) return "Pinne needs permission to contact your server";

  const previous = await loaded;
  await chrome.storage.local.set(settings);
  server.value = settings.server;
  if (previous && originPattern(previous.server) !== originPattern(settings.server)) {
    await chrome.permissions.remove({ origins: [originPattern(previous.server)] });
  }

  let response: Response;
  try {
    response = await callServer(settings, { method: "GET" });
  } catch {
    return "Saved, but couldn't reach the server. Check the address.";
  }
  if (response.status === 401) return "Saved, but the server refused the token";
  if (response.status !== 204) return `Saved, but this doesn't look like a Pinne server (${response.status})`;
  void chrome.runtime.sendMessage({ type: "retry" });
  return "Connected. You're ready to save pages.";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  status.textContent = "Testing…";
  saveAndTest().then(
    (message) => (status.textContent = message),
    () => (status.textContent = "Something went wrong. Please try again."),
  );
});
