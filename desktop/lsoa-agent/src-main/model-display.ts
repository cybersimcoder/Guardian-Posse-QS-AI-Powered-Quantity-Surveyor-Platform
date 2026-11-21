/** Display only. Never use these labels or sentences for selection or verification. */
export function modelDisplayName(tag: string): string {
  if (tag === "deterministic-local-health-v1") return "Local health summary (no AI model)";
  const match = /^llama(3\.[12])(?::([a-z0-9.-]+))?$/i.exec(tag);
  if (!match) return tag;
  const [, version, variant] = match;
  if (!variant) return `Llama ${version}`;
  if (variant === "latest") return `Llama ${version} (default tag)`;
  const size = /^(\d+(?:\.\d+)?)b$/.exec(variant);
  return size ? `Llama ${version} (${size[1]} billion parameters)` : tag;
}

const words = [
  "silver amber blue green red golden violet white gray copper black pink orange brown teal bronze",
  "fox owl otter hare deer raven robin heron wolf badger finch elk lynx bear swan falcon",
  "quietly slowly calmly gently steadily briskly lightly softly swiftly boldly patiently warily neatly happily lazily eagerly",
  "crosses passes approaches explores circles leaves reaches enters follows visits surveys skirts watches finds overlooks traverses",
  "bright misty still wet rocky shady open quiet grassy broad sunny cold low deep narrow clear",
  "meadow forest valley clearing field hillside orchard shoreline woodland garden canyon plateau river pasture ridge marsh",
  "dawn sunrise noon dusk midnight daybreak twilight sunset midday night morning sundown first-light moonrise nightfall teatime",
].map(list => list.split(" "));

/** A short recognition cue derived from the full digest. It is not unique. */
export function modelFingerprintSentence(digest: unknown): string | undefined {
  if (typeof digest !== "string" || !/^(?:sha256:)?[0-9a-f]{64}$/i.test(digest)) return undefined;
  const hex = digest.toLowerCase().replace(/^sha256:/, "");
  const indexes = Array<number>(words.length).fill(0);
  for (let i = 0; i < hex.length; i++) indexes[i % words.length] ^= Number.parseInt(hex[i], 16);
  const [color, animal, pace, verb, adjective, place, time] = words.map((list, i) => list[indexes[i]]);
  const article = (word: string) => /^[aeiou]/.test(word) ? "an" : "a";
  const when = time === "morning" || time === "evening" ? `in the ${time}` : `at ${time.replace("first-light", "first light")}`;
  return `${article(color).replace(/^./, c => c.toUpperCase())} ${color} ${animal} ${pace} ${verb} ${article(adjective)} ${adjective} ${place} ${when}.`;
}
