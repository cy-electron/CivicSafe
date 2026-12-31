// This function is self-contained for chrome.scripting.executeScript.
export function fillComplaint(bundle, options) {
  const origins = {
    bmc: "https://marg.mcgm.gov.in",
    rail: "https://railmadad.indianrailways.gov.in",
    state: "https://grievances.maharashtra.gov.in",
  };
  const mock =
    bundle.practice === true &&
    location.protocol === "chrome-extension:" &&
    location.pathname === "/practice.html";
  if (
    bundle.version !== 1 ||
    !Object.hasOwn(origins, bundle.route) ||
    (!mock &&
      (bundle.practice !== false || origins[bundle.route] !== location.origin))
  )
    return "Wrong portal or practice case. Nothing changed.";
  const names = options?.profile
    ? {
        name: [
          "complainant name",
          "name of complainant",
          "applicant name",
          "name of applicant",
        ],
        email: [
          "complainant email",
          "applicant email",
          "email address",
          "email id",
        ],
        mobile: [
          "complainant mobile",
          "applicant mobile",
          "mobile number",
          "mobile no.",
          "mobile no",
        ],
      }
    : {
        description: [
          "description",
          "complaint description",
          "grievance description",
          "complaint details",
          "grievance details",
          "complaintdescription",
          "grievancedescription",
        ],
        area: [
          "incident area",
          "complaint area",
          "incident locality",
          "complaint locality",
        ],
        ward: ["ward", "ward name", "incident ward"],
        latitude: ["latitude", "incident latitude"],
        longitude: ["longitude", "incident longitude"],
        category: [
          "complaint category",
          "grievance category",
          "nature of grievance",
        ],
      };
  const filled = [];
  for (const [key, aliases] of Object.entries(names)) {
    if (options?.skip?.includes(key)) continue;
    const value = (options?.profile || bundle.fields)[key];
    if (!value || typeof value !== "string" || value.length > 1000) continue;
    const matches = Array.from(
      document.querySelectorAll("textarea,input,select"),
    ).filter((el) => {
      if (
        !(
          options?.profile
            ? ["text", "email", "tel"]
            : ["textarea", "text", "number", "select-one"]
        ).includes(el.type) ||
        el.disabled ||
        el.readOnly ||
        el.value ||
        !el.getClientRects().length ||
        el.matches(":disabled") ||
        el.closest("[hidden],[inert]") ||
        getComputedStyle(el).visibility !== "visible"
      )
        return false;
      if (el.type === "number" && !["latitude", "longitude"].includes(key))
        return false;
      if (el.maxLength >= 0 && el.maxLength < value.length) return false;
      const label = el.labels?.[0]?.innerText || "";
      const aria = el.getAttribute("aria-label") || "";
      if (
        !el.required &&
        el.getAttribute("aria-required") !== "true" &&
        ![label, aria, el.placeholder || ""].some((t) => t.includes("*"))
      )
        return false;
      if (
        el.type === "select-one" &&
        !["ward", "area", "category"].includes(key)
      )
        return false;
      const labels = [label, aria, el.placeholder, el.name, el.id]
        .filter(Boolean)
        .map((s) =>
          s
            .trim()
            .toLowerCase()
            .replace(/[*:]/g, "")
            .replace(/[_-]+/g, " ")
            .trim(),
        );
      if (options?.profile) {
        if (
          /otp|password|verification|one.time|captcha|login|token|security|aadhaar|reporter|informer|victim|witness|third.party/i.test(
            labels.join(" ") + " " + el.autocomplete,
          )
        )
          return false;
        if (
          el.form?.querySelector(
            'input[type="password"],input[autocomplete="one-time-code"]',
          )
        )
          return false;
        return aliases.includes(labels[0]);
      }
      if (
        /password|otp|mobile|captcha|phone|email|contact|identity|personal|resident|applicant|sender|address|complainant|login|token|aadhaar|verification|security|one.time/i.test(
          labels.join(" ") + " " + el.autocomplete,
        )
      )
        return false;
      return aliases.includes(labels[0]);
    });
    if (matches.length !== 1) continue;
    const el = matches[0];
    let target = value;
    if (el.type === "select-one") {
      const options = Array.from(el.options).filter(
        (o) =>
          o.value &&
          !o.matches(":disabled") &&
          !o.hidden &&
          o.text.trim().toLowerCase() === value.trim().toLowerCase(),
      );
      if (options.length !== 1) continue;
      target = options[0].value;
      if (Array.from(el.options).filter((o) => o.value === target).length !== 1)
        continue;
    }
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(el),
      "value",
    ).set.call(el, target);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    if (el.value === target) filled.push(key);
  }
  const remaining = Array.from(
    document.querySelectorAll(
      "input:required,textarea:required,select:required,[aria-required=true]",
    ),
  ).filter(
    (el) =>
      el.getClientRects().length &&
      !el.matches(":disabled") &&
      el.validity?.valueMissing,
  ).length;
  const message = filled.length
    ? "Filled " + filled.join(", ") + ". Review all fields before submitting."
    : "No clear required fields matched. Check the portal and copy any missing values manually.";
  return options
    ? {
        filled,
        message:
          message +
          " " +
          remaining +
          " marked fields still missing. Check custom menus too.",
      }
    : message;
}
