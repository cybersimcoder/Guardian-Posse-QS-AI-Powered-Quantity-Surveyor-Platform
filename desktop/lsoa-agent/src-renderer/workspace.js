(() => {
  const views = [
    { key: "dashboard", link: "home-link", heading: "dashboard-heading", panels: ["dashboard-view"] },
    { key: "governance", link: "governance-link", heading: "governance-console-heading", panels: ["governance-view"] },
    { key: "pis", link: "pis-link", heading: "pis-heading", panels: ["pis-view"] },
    { key: "tools", link: "tools-link", heading: "tools-heading", panels: ["tools-view", "tools-extra"] },
    { key: "training", link: "training-link", heading: "lab-heading", panels: ["training-view"] },
  ];
  let active;
  let trainingTimer;
  let pisTimer;

  function showView(moveFocus) {
    const selected = views.find(({ key }) => location.hash === `#${key}`) ?? views[0];
    if (selected === active) return;
    active = selected;

    for (const { key, link, panels } of views) {
      const current = key === active.key;
      for (const panel of panels) document.getElementById(panel).hidden = !current;
      const anchor = document.getElementById(link);
      if (current) anchor.setAttribute("aria-current", "page");
      else anchor.removeAttribute("aria-current");
    }

    clearInterval(trainingTimer);
    if (active.key === "training") {
      void refreshTraining();
      trainingTimer = setInterval(() => void refreshTraining(), 2_000);
    }
    clearInterval(pisTimer);
    if (active.key === "pis" && typeof refreshPis === "function") {
      void refreshPis();
      pisTimer = setInterval(() => void refreshPis(), 5_000);
    }
    if (moveFocus) {
      window.scrollTo(0, 0);
      document.getElementById(active.heading).focus({ preventScroll: true });
    }
  }

  window.addEventListener("hashchange", () => showView(true));
  showView(Boolean(location.hash));
})();
