(() => {
  const shell = document.querySelector("main.shell");
  const pis = document.getElementById("pis-view");
  const governance = document.getElementById("governance-console-heading")?.closest("section");
  const existing = [...shell.children].filter(el =>
    !["HEADER", "NAV", "FOOTER", "SCRIPT"].includes(el.tagName) && el !== pis);
  const dashboardHidden = new Map(existing.map(panel => [panel, panel.hidden]));
  let active = null;
  let timer;
  function showView(focus) {
    const key = location.hash === "#pis" ? "pis" : location.hash === "#governance" ? "governance" : "dashboard";
    if (active === "dashboard") for (const panel of existing) dashboardHidden.set(panel, panel.hidden);
    for (const panel of existing) panel.hidden = key === "dashboard" ? dashboardHidden.get(panel) :
      key === "pis" || panel !== governance;
    active = key;
    pis.hidden = key !== "pis";
    for (const [name, id] of [["dashboard", "home-link"], ["governance", "governance-link"], ["pis", "pis-link"]]) {
      const link = document.getElementById(id);
      if (name === key) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    }
    clearInterval(timer);
    if (key === "pis") {
      void window.refreshPis?.();
      timer = setInterval(() => void window.refreshPis?.(), 5000);
    }
    if (focus) {
      const heading = key === "pis" ? document.getElementById("pis-heading") :
        key === "governance" ? document.getElementById("governance-console-heading") : document.querySelector("h1");
      heading?.setAttribute("tabindex", "-1"); heading?.focus(); window.scrollTo(0, 0);
    }
  }
  window.addEventListener("hashchange", () => showView(true));
  showView(Boolean(location.hash));
})();
