import { CrmJourneyError } from "./crmJourneyRelationships.js";

function civil(at: Date, zone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(at);
  } catch { throw new CrmJourneyError(400, "Choose a valid IANA time zone."); }
  const p = Object.fromEntries(parts.map(v => [v.type, v.value]));
  return [Number(p.year), Number(p.month), Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)];
}
const asUTC = (p: number[]) => Date.UTC(p[0], p[1] - 1, p[2], p[3] ?? 0, p[4] ?? 0, p[5] ?? 0);

/** Weekdays only; no unstated holiday calendar. Reject DST gaps/overlaps. */
export function followUpDueAt(anchor: Date, days: number, zone: string, localTime: string) {
  const p = civil(anchor, zone);
  const date = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (![0, 6].includes(date.getUTCDay())) remaining--;
  }
  const [hour, minute] = localTime.split(":").map(Number);
  const desired = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute);
  let guess = desired;
  for (let i = 0; i < 5; i++) guess += desired - asUTC(civil(new Date(guess), zone));
  if (asUTC(civil(new Date(guess), zone)) !== desired)
    throw new CrmJourneyError(400, "That local time does not exist during a daylight-saving transition. Choose another time.");
  if ([-3600000, -1800000, 1800000, 3600000].some(offset => asUTC(civil(new Date(guess + offset), zone)) === desired))
    throw new CrmJourneyError(400, "That local time is ambiguous during a daylight-saving transition. Choose another time.");
  return new Date(guess);
}
