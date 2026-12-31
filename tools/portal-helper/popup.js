const el = (id) => document.getElementById(id);
const say = (s) => (el("message").textContent = s);
async function send(type, data = {}) {
  try {
    const response = await chrome.runtime.sendMessage({ type, ...data });
    if (response?.message) say(response.message);
    return response || {};
  } catch {
    say("Connection unavailable. Refresh the reviewer desk.");
    return {};
  }
}
const info = await send("info");
el("status").textContent = !info.active
  ? "No connected case. Open a reserved case in CivicSafe."
  : info.route.toUpperCase() +
    " · " +
    (info.here ? info.status : "Return to the connected portal tab.");
el("clear").hidden = !info.active;
const enabled = info.active && info.here && !info.practice;
el("connected").hidden = el("identity").hidden = !enabled;
if (enabled) el("receipt").value = (await send("selection")).value || "";
el("clear").onclick = async () => {
  await send("clear");
  window.close();
};
el("rescan").onclick = () => send("rescan");
el("send").onclick = () => send("receipt", { value: el("receipt").value });
const keys = ["name", "mobile", "email"];
for (const k of keys) el(k).value = info.profile?.[k] || "";
el("profile").onsubmit = (e) => {
  e.preventDefault();
  send("profile", {
    profile: Object.fromEntries(keys.map((k) => [k, el(k).value.trim()])),
  });
};
el("forget").onclick = () => {
  for (const k of keys) el(k).value = "";
  send("forget");
};
el("identity").onclick = () => {
  if (
    window.confirm(
      "Use your saved filer details on this portal? Confirm it permits you to file this complaint.",
    )
  )
    send("identity");
};
