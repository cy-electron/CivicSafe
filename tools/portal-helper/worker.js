import { fillComplaint } from "./fields.mjs";
const routes = {
  bmc: "https://marg.mcgm.gov.in/MARG/welcomePage.html",
  rail: "https://railmadad.indianrailways.gov.in/madad/final/ComplaintOnStation.jsp",
  state: "https://grievances.maharashtra.gov.in/en",
};
const practiceUrl = chrome.runtime.getURL("practice.html"),
  popup = chrome.runtime.getURL("popup.html");
const store = chrome.storage.session;
const expire = async () => {
  await store.remove("job");
  await chrome.alarms.clear("expiry");
};
const tell = (j, type, extra = {}) =>
  chrome.tabs
    .sendMessage(
      j.source,
      { type, attempt: j.attempt, channel: j.channel, ...extra },
      { frameId: 0 },
    )
    .catch(() => false);
const valid = (j, url) =>
  j.bundle.practice
    ? url === practiceUrl
    : new URL(url).origin === new URL(routes[j.bundle.route]).origin;
async function read() {
  const { job } = await store.get("job");
  if (job && job.until <= Date.now()) {
    await expire();
    return;
  }
  return job;
}
async function begin(m, sender, j) {
  const u = new URL(sender.url),
    test =
      u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  if (
    (!test && u.origin !== "https://civicsafe-kcix.onrender.com") ||
    u.pathname !== "/admin" ||
    !sender.tab ||
    sender.frameId !== 0
  )
    throw Error();
  const b = m.bundle;
  if (
    !b ||
    b.practice !== test ||
    !Object.hasOwn(routes, b.route) ||
    b.version !== 1 ||
    !b.fields?.description ||
    Object.keys(b.fields).sort().join() !==
      "area,category,description,latitude,longitude,ward" ||
    Object.values(b.fields).some(
      (v) => typeof v !== "string" || v.length > 1000,
    )
  )
    throw Error();
  if (j) {
    if (j.attempt !== m.attempt || j.source !== sender.tab.id)
      return {
        message:
          "Another case is connected. Finish it or disconnect in the extension first.",
      };
    const existing = await chrome.tabs.get(j.tab).catch(() => null);
    if (existing) {
      await store.set({ job: { ...j, channel: m.channel } });
      await chrome.tabs.update(j.tab, { active: true });
      return {
        message:
          "Returned to the original portal tab. Check for a receipt before retrying.",
      };
    }
    await expire();
  }
  // The request queue serialises incoming "ready" events behind this reservation.
  const tab = await chrome.tabs.create({
    url: test ? practiceUrl : routes[b.route],
    active: true,
  });
  const job = {
    tab: tab.id,
    source: sender.tab.id,
    attempt: m.attempt,
    channel: m.channel,
    until: Date.now() + 900000,
    bundle: { version: 1, route: b.route, practice: test, fields: b.fields },
    filled: [],
    status: "Waiting for the complaint form.",
  };
  await store.set({ job });
  await chrome.alarms.create("expiry", { when: job.until });

  return {
    message:
      "Connected for 15 minutes. Review the portal tab. Return the complaint ID using the extension.",
  };
}
async function fill(j, manual) {
  const tab = await chrome.tabs.get(j.tab);
  if (!valid(j, tab.url) || !(await tell(j, "alive"))) throw Error();
  if (j.bundle.practice) return;
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: j.tab },
    func: fillComplaint,
    args: [j.bundle, { skip: manual ? [] : j.filled }],
  });
  const status = result.result;
  if (!status?.filled) return;
  j.filled = [...new Set([...j.filled, ...status.filled])];
  j.status = status.message;
  await store.set({ job: j });
  await tell(j, "notice", { message: j.status });
}
async function handle(m, sender) {
  if (sender.id !== chrome.runtime.id) throw Error();
  const j = await read();
  if (m.type === "begin") return begin(m, sender, j);
  if (m.type === "end") {
    if (j && j.source === sender.tab?.id && m.channel === j.channel)
      await expire();
    return {};
  }
  const toolbar = sender.url === popup;
  if (toolbar && m.type === "forget") {
    await store.remove("profile");
    return { message: "Profile cleared." };
  }
  if (toolbar && m.type === "profile") {
    const p = m.profile;
    if (
      !p ||
      !["name", "email", "mobile"].every(
        (k) => typeof p[k] === "string" && p[k].length < 120,
      )
    )
      throw Error();
    await store.set({
      profile: { name: p.name, email: p.email, mobile: p.mobile },
    });
    return { message: "Filer profile saved for this browser session." };
  }
  if (toolbar && m.type === "info") {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    return {
      active: !!j,
      here: j?.tab === tab?.id,
      status: j?.status,
      route: j?.bundle.route,
      practice: j?.bundle.practice,
      profile: (await store.get("profile")).profile,
    };
  }
  if (!j) return { message: "No active case. Start from CivicSafe." };
  if (toolbar && m.type === "clear") {
    await expire();
    await tell(j, "notice", {
      message: "Disconnected. The case is still reserved.",
    });
    return { message: "Disconnected." };
  }
  if (
    !toolbar &&
    (sender.tab?.id !== j.tab || sender.frameId !== 0 || !valid(j, sender.url))
  )
    throw Error();
  if (toolbar) {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (tab.id !== j.tab || !valid(j, tab.url)) throw Error();
  }
  if (m.type === "ready" && !toolbar && !j.bundle.practice) {
    await fill(j, false);
    return { watch: true };
  }
  if (
    m.type === "practice" &&
    j.bundle.practice &&
    sender.url === practiceUrl &&
    (await tell(j, "alive"))
  )
    return { bundle: j.bundle };
  if (m.type === "receipt" && (toolbar || j.bundle.practice)) {
    const value = String(m.value || "")
      .trim()
      .toUpperCase();
    if (!/^(?=.*[0-9])[A-Z0-9][A-Z0-9_/-]{3,59}$/.test(value))
      return { message: "Check the complaint ID." };
    if (!(await tell(j, "receipt", { value }))) throw Error();
    await expire();
    await chrome.tabs.update(j.source, { active: true });
    return { message: "Returned for confirmation." };
  }
  if (!toolbar || j.bundle.practice || !(await tell(j, "alive"))) throw Error();
  if (m.type === "rescan") {
    await fill(j, true);
    return { message: j.status };
  }
  if (m.type === "identity") {
    const { profile } = await store.get("profile");
    if (!profile)
      return { message: "Save your authorised filing details first." };
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: j.tab },
      func: fillComplaint,
      args: [j.bundle, { profile }],
    });
    return { message: r.result?.message || "Check the portal." };
  }
  if (m.type === "selection") {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: j.tab },
      func: (origin) => {
        if (
          location.origin !== origin ||
          document.activeElement?.matches("input,textarea,[contenteditable]")
        )
          return "";
        const valid = (value) =>
          /^(?=.*[0-9])[a-zA-Z0-9][a-zA-Z0-9_/-]{3,59}$/.test(value);
        const selected = String(window.getSelection()).trim();
        if (selected) return valid(selected) ? selected : "";
        const ids = new Set();
        for (const line of document.body.innerText
          .slice(0, 40000)
          .split(/\n/)) {
          const match = line
            .trim()
            .match(
              /^(?:complaint|grievance|ticket|docket)\s+(?:id|number|no\.?|reference)\s*[:#-]?\s*([A-Za-z0-9_/-]{4,60})$/i,
            );
          if (match && valid(match[1])) ids.add(match[1]);
        }
        return ids.size === 1 ? [...ids][0] : "";
      },
      args: [new URL(routes[j.bundle.route]).origin],
    });
    return { value: r.result || "" };
  }
  throw Error();
}
let queue = Promise.resolve();
function enqueue(work) {
  queue = queue.then(work).catch(() => ({
    message: "No matching active filing. Check the case and destination.",
  }));
  return queue;
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  enqueue(() => handle(m, sender)).then(reply);
  return true;
});
chrome.tabs.onRemoved.addListener((id) =>
  enqueue(async () => {
    const j = await read();
    if (j && (id === j.tab || id === j.source)) await expire();
  }),
);
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "expiry") enqueue(read);
});
