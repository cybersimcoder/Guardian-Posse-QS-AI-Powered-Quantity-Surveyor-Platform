const get = (id) => document.getElementById(id);
const input = get("layer-review-file");
const clear = get("clear-layer-review");
const status = get("layer-review-status");
const results = get("layer-review-results");
let generation = 0;
let timer;

function reset(message) {
  clearTimeout(timer);
  results.hidden = true;
  for (const key of ["two", "three"]) {
    get(`layer-${key}-summary`).textContent = "";
    get(`layer-${key}-findings`).replaceChildren();
  }
  status.textContent = message;
}

function render(record) {
  const { layerTwo, layerThree } = reviewLayerEvidence(record);
  for (const [key, result] of [["two", layerTwo], ["three", layerThree]]) {
    get(`layer-${key}-summary`).textContent = result.summary;
    get(`layer-${key}-findings`).replaceChildren(...result.findings.map((finding) => {
      const item = document.createElement("li");
      item.textContent = finding;
      return item;
    }));
  }
  results.hidden = false;
  status.textContent = "Local review loaded. Source and approval were not independently verified.";
  const expiries = [layerTwo.until, layerThree.until].filter((value) => value !== null);
  if (expiries.length) timer = setTimeout(() => render(record), Math.max(0, Math.min(...expiries) - Date.now()));
}

clear.addEventListener("click", () => {
  generation += 1;
  input.value = "";
  clear.disabled = true;
  reset("Review cleared.");
});
input.addEventListener("change", async () => {
  const ticket = ++generation;
  const file = input.files[0];
  input.value = "";
  clear.disabled = !file;
  if (!file) { reset("No export selected."); return; }
  reset("Reading the selected export…");
  try {
    if (file.size > maxReviewBytes) throw new Error("Choose a JSON export no larger than 128 KiB.");
    const text = await file.text();
    if (ticket !== generation) return;
    let record;
    try { record = JSON.parse(text); }
    catch { throw new Error("This file is not valid JSON."); }
    render(record);
  } catch (error) {
    if (ticket === generation) reset(error instanceof Error ? error.message : "The selected export could not be read.");
  }
});
