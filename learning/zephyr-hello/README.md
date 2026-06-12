# Zephyr "Hello World" — your first RTOS, in QEMU (no hardware)

This is a tiny starter app for learning Zephyr. It prints from **two threads**
running on one simulated CPU, so you can watch the RTOS scheduler hand the CPU
back and forth. Everything runs in **QEMU** — you don't need any hardware.

> **Where to run this:** do it on your own computer (Linux, macOS, or Windows
> with WSL2). Embedded toolchains are big and this is where you'll eventually
> plug in real hardware. Your Replit container has none of the tools installed,
> and the Zephyr SDK is several GB — not a good fit for the cloud workspace.

---

## What's in here

| File             | What it's for                                                    |
| ---------------- | ---------------------------------------------------------------- |
| `src/main.c`     | The program: `main` plus a second `worker` thread.               |
| `CMakeLists.txt` | Tells the Zephyr build system this is an app and where the code is. |
| `prj.conf`       | Build-time feature switches (Kconfig).                           |
| `.gitignore`     | Keeps the large `build/` folder out of git.                      |

---

## One-time setup (do this once per machine)

You're installing three things: the **host tools** (cmake/ninja/etc.), the
**Zephyr source tree** (via a tool called `west`), and the **Zephyr SDK** (the
cross-compilers + QEMU).

1. **Install host dependencies** — follow the short OS-specific list in the
   official guide (it's the most reliable, per-OS source):
   <https://docs.zephyrproject.org/latest/develop/getting_started/index.html>
   (cmake ≥ 3.20, ninja, python3, dtc, gperf, plus a couple libs).

2. **Get west and the Zephyr tree:**
   ```bash
   pip install --user west
   west init ~/zephyrproject
   cd ~/zephyrproject
   west update              # downloads Zephyr + modules (a few minutes)
   west zephyr-export       # makes ZEPHYR_BASE discoverable by CMake
   pip install -r ~/zephyrproject/zephyr/scripts/requirements.txt
   ```

3. **Install the Zephyr SDK (just the x86 toolchain to start, keeps it small):**
   ```bash
   cd ~/zephyrproject/zephyr
   west sdk install -t x86_64-zephyr-elf
   ```

---

## Step 1 — prove your toolchain works (built-in sample)

Before running *our* app, confirm the install is healthy with Zephyr's own
sample:

```bash
cd ~/zephyrproject/zephyr
west build -p always -b qemu_x86 samples/hello_world
west build -t run
```

You should see `Hello World! qemu_x86`. Quit QEMU with **Ctrl-a, then x**.

If that worked, your setup is good. 🎉

## Step 2 — build and run THIS app

Point the build at this folder (adjust the path to wherever you cloned the repo):

```bash
cd ~/zephyrproject/zephyr
west build -p always -b qemu_x86 /path/to/this/repo/learning/zephyr-hello
west build -t run
```

Expected output (the two threads interleaving):

```
Hello from Zephyr on qemu_x86!
Two threads share one CPU below — that hand-off is the RTOS scheduler.

[main]   heartbeat 0 at 0 ms
  [worker] still here at 0 ms
[main]   heartbeat 1 at 1000 ms
  [worker] still here at 1500 ms
[main]   heartbeat 2 at 2000 ms
[main]   heartbeat 3 at 3000 ms
  [worker] still here at 3000 ms
...
```

Quit QEMU with **Ctrl-a, then x**.

---

## What just happened (the RTOS concepts)

- **Threads.** `main` is a thread. We created a second one, `worker`, with its
  own stack and priority. An RTOS runs many threads on (often) one CPU.
- **The scheduler.** When a thread calls `k_msleep()`, it gives up the CPU so
  another ready thread can run. That hand-off — done for you — is the heart of
  an RTOS.
- **Timing.** `k_uptime_get()` is milliseconds since boot. Notice `main` ticks
  every 1000 ms and `worker` every 1500 ms — they drift in and out of sync.
- **Kconfig (`prj.conf`).** Features are compiled in/out here, so the image only
  contains what you ask for. That's how RTOSes stay tiny.

---

## Try these next (small, safe experiments)

1. Change `worker`'s `k_msleep(1500)` to `500` and rebuild — it now prints
   faster than main.
2. Give `worker` a **higher** priority (a *lower* number, e.g. `WORKER_PRIORITY 3`)
   and see how output ordering changes.
3. Swap the board to a simulated ARM Cortex-M: `-b qemu_cortex_m3`. Same code,
   different CPU — that's the portability idea in action.

When you're comfortable here, the next rung is building this same C against a
**real RTOS SDK** (e.g. Zephyr's `west` toolchain on a dev board, then the
VxWorks SDK) — which is exactly the portability work the project's RTOS gate
describes.
