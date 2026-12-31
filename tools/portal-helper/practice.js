import { fillComplaint } from "./fields.mjs";
const el = (id) => document.getElementById(id);
const { bundle } = await chrome.runtime.sendMessage({ type: "practice" });
if (bundle?.practice) {
  el("agency").textContent =
    bundle.route.toUpperCase() + " · Practice complaint";
  const result = fillComplaint(bundle, {});
  el("message").textContent = result.message;
  const code = "DEMO-" + crypto.randomUUID().slice(0, 8).toUpperCase() + "1";
  el("send").disabled = false;
  el("send").textContent = "Return sample receipt " + code;
  el("send").onclick = async () => {
    el("send").disabled = true;
    const response = await chrome.runtime.sendMessage({
      type: "receipt",
      value: code,
    });
    el("message").textContent = response.message;
  };
} else
  el("message").textContent =
    "No practice connection. Start from a reserved local case.";
