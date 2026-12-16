import { useLayoutEffect } from "react";

/** Presentation only. Include body-level portals in the active module's theme. */
export function useJacobDocumentModule(moduleId: string | null) {
  useLayoutEffect(() => {
    const previous = document.body.getAttribute("data-jacob-module");
    if (moduleId) document.body.setAttribute("data-jacob-module", moduleId);
    else document.body.removeAttribute("data-jacob-module");
    return () => {
      if (document.body.getAttribute("data-jacob-module") !== moduleId) return;
      if (previous) document.body.setAttribute("data-jacob-module", previous);
      else document.body.removeAttribute("data-jacob-module");
    };
  }, [moduleId]);
}
