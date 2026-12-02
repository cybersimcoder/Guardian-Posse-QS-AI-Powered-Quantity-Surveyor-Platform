import { describe, expect, it } from "vitest";
import routes from "../generated/routes.json";
import { JACOB_AREAS, JACOB_ENGINEERING_CATALOGUE, JACOB_QUICK_LINKS, JACOB_MODULES, JACOB_VISIBLE_MODULES, canonicalHref, filterVisibleRoutes, isHiddenHref } from "../areas";

const all = [...JACOB_QUICK_LINKS, ...[...JACOB_AREAS, ...JACOB_ENGINEERING_CATALOGUE].flatMap(a => a.links)];
describe("Jacob navigation", () => {
  it("makes the accurate desktop download destination a single direct priority link", () => {
    expect(JACOB_QUICK_LINKS).toContainEqual(expect.objectContaining({ label: "Jacob Desktop Download", href: "/lsoa-desktop-agent/" }));
    expect(all.filter(l => canonicalHref(l.href) === "/lsoa-desktop-agent")).toHaveLength(1);
  });
  it("makes the Nuclear sandbox a single direct everyday destination", () => {
    expect(JACOB_QUICK_LINKS).toContainEqual(expect.objectContaining({ label: "Air Monitoring Sandbox", href: "/air-monitoring-sandbox" }));
    expect(all.filter(l => canonicalHref(l.href) === "/air-monitoring-sandbox")).toHaveLength(1);
  });
  it("has globally unique canonical destinations", () => {
    const c = all.map(l => canonicalHref(l.href));
    expect(new Set(c).size).toBe(c.length);
    expect(canonicalHref("/a/")).toBe(canonicalHref("/a?x=1"));
  });
  it("hides CRM, Talent Scout and Legal AI but keeps raw modules and routes", () => {
    expect(all.some(l => isHiddenHref(l.href))).toBe(false);
    expect(JACOB_MODULES).toHaveLength(10);
    expect(JACOB_VISIBLE_MODULES.map(m => m.id)).not.toEqual(expect.arrayContaining(["guardian-crm"]));
    expect(JACOB_VISIBLE_MODULES.some(m => ["guardian-crm", "kojie-talent-scout", "verified-legal-ai"].includes(m.id))).toBe(false);
    expect(filterVisibleRoutes(routes as { href: string; module?: string }[]).some(r => isHiddenHref(r.href))).toBe(false);
    expect(isHiddenHref("/legal")).toBe(false);
    expect(isHiddenHref("/talent-scout/")).toBe(true);
  });
  it("keeps engineering discoverable", () => {
    expect(all.some(l => l.href === "/kojie-tools")).toBe(true);
    expect(JACOB_ENGINEERING_CATALOGUE.map(a => a.label)).toEqual(expect.arrayContaining(["Nuclear", "Cybersecurity", "Laser & Photonics"]));
    expect(JACOB_AREAS.length).toBeLessThanOrEqual(5);
  });
});
