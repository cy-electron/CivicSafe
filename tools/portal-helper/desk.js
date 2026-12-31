// Isolated-world bridge. Only a real click on a reserved filing authorises a launch.
if (location.pathname === "/admin" && window === window.top) {
  let attempt = "",
    until = 0,
    current = "";
  const report = (message, receipt) =>
    window.postMessage(
      { type: "CS_ASSIST_RESULT", channel: current, message, receipt },
      location.origin,
    );
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest?.("button[data-civic-launch]");
      if (!event.isTrusted || !button || button.disabled) return;
      attempt = button.dataset.civicLaunch;
      until = Date.now() + 16000;
    },
    true,
  );
  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (data?.type === "CS_ASSIST_END" && data.channel === current) {
      current = "";
      chrome.runtime
        .sendMessage({ type: "end", channel: data.channel })
        .catch(() => {});
      return;
    }
    if (
      data?.type !== "CS_ASSIST_BEGIN" ||
      !attempt ||
      attempt !== data.attempt ||
      Date.now() > until ||
      !document.querySelector("button[data-civic-launch]")
    )
      return;
    until = 0;
    current = data.channel;
    try {
      const r = await chrome.runtime.sendMessage({
        type: "begin",
        channel: current,
        attempt,
        bundle: data.bundle,
      });
      if (data.channel === current) report(r.message);
    } catch {
      report("Extension unavailable. Reload the review desk and try again.");
    }
  });
  chrome.runtime.onMessage.addListener((m, sender, respond) => {
    if (
      sender.id !== chrome.runtime.id ||
      !current ||
      m.channel !== current ||
      location.pathname !== "/admin" ||
      document.querySelector("[data-civic-launch]")?.dataset.civicLaunch !==
        m.attempt
    )
      return;
    if (m.type === "receipt") report("", m.value);
    if (m.type === "notice") report(m.message);
    respond(true);
  });
}
