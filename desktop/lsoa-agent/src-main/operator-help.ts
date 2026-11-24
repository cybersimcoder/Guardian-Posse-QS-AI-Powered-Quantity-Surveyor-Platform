import { app, dialog, Menu, MenuItem, shell } from "electron";
import fs from "node:fs";
import path from "node:path";

/** Local-only help, shipped in the same archive as the app. Never opens a web fallback. */
export function installOperatorHelp(): void {
  const menu = Menu.getApplicationMenu() ?? Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { role: "fileMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" },
  ]);
  const item = new MenuItem({
    label: "QuickStart and safe uninstall",
    click: async () => {
      const file = app.isPackaged
        ? path.join(process.resourcesPath, "operator/QuickStart.html")
        : path.resolve(__dirname, "../../../generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html");
      try {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("missing");
        const error = await shell.openPath(file);
        if (error) throw new Error("open");
      } catch {
        dialog.showErrorBox("Guardian Posse QuickStart unavailable",
          "The local guide could not be opened. Obtain the matching approved release manual from your administrator. No online fallback was opened.");
      }
    },
  });
  const help = menu.items.find(entry => entry.role === "help" || entry.label.replaceAll("&", "") === "Help");
  if (help?.submenu) help.submenu.append(item);
  else {
    const submenu = new Menu();
    submenu.append(item);
    menu.append(new MenuItem({ role: "help", label: "Help", submenu }));
  }
  Menu.setApplicationMenu(menu);
}
