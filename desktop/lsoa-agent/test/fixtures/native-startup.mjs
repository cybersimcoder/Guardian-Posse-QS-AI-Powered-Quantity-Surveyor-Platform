// A native fixture must settle even when startup fails before loadFile is reached.
// Keep this timer referenced and clear it on every path; never force the worker out.
export async function waitForNativeStartup(start, timeoutMs = 3000) {
  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(
        `Fixture main window did not load within ${timeoutMs}ms`,
      )), timeoutMs);
      start({ loaded: resolve, failed: reject });
    });
  } finally {
    clearTimeout(timer);
  }
}
