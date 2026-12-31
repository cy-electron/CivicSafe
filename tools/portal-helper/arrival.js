// Only an explicitly connected tab may ask for a form pass.
if (window === window.top) {
  let observer, timer;
  async function check() {
    try {
      const active = await chrome.runtime.sendMessage({ type: "ready" });
      if (!active?.watch) return;
      observer = new MutationObserver((records) => {
        if (
          !records.some(
            (r) =>
              r.type === "attributes" ||
              Array.from(r.addedNodes).some(
                (n) =>
                  n.nodeType === 1 &&
                  (n.matches("input,textarea,select,option") ||
                    n.querySelector("input,textarea,select,option")),
              ),
          )
        )
          return;
        clearTimeout(timer);
        timer = setTimeout(async () => {
          try {
            const next = await chrome.runtime.sendMessage({ type: "ready" });
            if (!next?.watch) observer.disconnect();
          } catch {
            observer.disconnect();
          }
        }, 400);
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["required", "aria-required", "disabled", "hidden"],
      });
      setTimeout(() => observer.disconnect(), 900000);
    } catch {
      observer?.disconnect();
    }
  }
  check();
}
