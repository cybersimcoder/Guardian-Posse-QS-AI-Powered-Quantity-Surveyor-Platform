import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const routeSource = readFileSync(new URL("./kojie-hub.ts", import.meta.url), "utf8");
const sectionStart = routeSource.indexOf('# ── 5.5. Legacy HaK5 auto-sync migration');
const sectionEnd = routeSource.indexOf('# ── 6. ARCS', sectionStart);
const legacyHaK5InstallerSection = routeSource.slice(sectionStart, sectionEnd);

describe("legacy Pi2 installer HaK5 migration", () => {
  it("removes automatic collection and disables unsafe upgrade behavior", () => {
    expect(sectionStart).toBeGreaterThanOrEqual(0);
    expect(sectionEnd).toBeGreaterThan(sectionStart);

    expect(legacyHaK5InstallerSection).toContain(
      "sudo rm -f /etc/udev/rules.d/99-gp-hak5.rules",
    );
    expect(legacyHaK5InstallerSection).toContain(
      "sudo tee /opt/guardian-posse/scripts/loot-sync.sh",
    );
    expect(legacyHaK5InstallerSection).toContain("sudo udevadm control --reload-rules");
    expect(legacyHaK5InstallerSection.indexOf("sudo rm -f /etc/udev/rules.d/99-gp-hak5.rules"))
      .toBeLessThan(
        legacyHaK5InstallerSection.indexOf("sudo tee /opt/guardian-posse/scripts/loot-sync.sh"),
      );
    expect(legacyHaK5InstallerSection.indexOf("sudo tee /opt/guardian-posse/scripts/loot-sync.sh"))
      .toBeLessThan(legacyHaK5InstallerSection.indexOf("sudo udevadm control --reload-rules"));
    expect(legacyHaK5InstallerSection).toContain("exit 1");
    expect(legacyHaK5InstallerSection).not.toMatch(/SUBSYSTEM\s*==|RUN\+=/);
    expect(legacyHaK5InstallerSection).not.toMatch(/\/dev\/sd[b-z]/);
    expect(legacyHaK5InstallerSection).not.toMatch(/\bcp\s+-r\b/);
    expect(legacyHaK5InstallerSection).not.toMatch(/\bmount\s+/);
    expect(legacyHaK5InstallerSection).not.toMatch(/\bcurl\s+/);

    expect(legacyHaK5InstallerSection).toContain(
      "Existing loot evidence retained at /opt/guardian-posse/loot/",
    );
    expect(legacyHaK5InstallerSection).not.toMatch(/\brm\b[^\n]*\/opt\/guardian-posse\/loot/);
    expect(legacyHaK5InstallerSection).toContain(
      "scripts/spiderclaw-pi/install-pentest-pi.sh",
    );
    expect(legacyHaK5InstallerSection).toContain("operator-invoked mounted HaK5 collection");
  });
});