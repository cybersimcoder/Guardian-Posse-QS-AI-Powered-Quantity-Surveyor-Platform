# Makefile — GP-RTOS Native Governance Harness (static allocation)
# Guardian Posse · FAM-GR GP-#629–#632 + FAM-NL GP-#637–#640 + FAM-C2 GP-#641–#644
#
# 100% Guardian Posse IP. Zero external dependencies (bundled SHA-256).
# Builds NC2-LZ77 (gp_nc2.c) + CRTA receipt chain (gp_crta.c + gp_sha256.c)
# + FreeRTOS POSIX demo — no libssl, no OpenSSL, no third-party libs.
#
# Prerequisites (Debian/Ubuntu/Raspberry Pi OS):
#   sudo apt-get install -y gcc make
#   (That's it — no libssl-dev needed)
#
# Usage:
#   make run       — build and run the governance demo
#   make arm-check — verify NC2+CRTA compile clean for aarch64 (cross-compiler)
#   make clean     — remove build artefacts

CC     ?= gcc
BUILD  := build

# ── FreeRTOS kernel (shared with existing harness — MIT licence) ──────────────
KERNEL := ../atombeam-codec-harness/freertos/kernel
PORT   := $(KERNEL)/portable/ThirdParty/GCC/Posix

# ── Include paths ─────────────────────────────────────────────────────────────
INCLUDES := \
    -I. \
    -Iinclude \
    -I$(KERNEL)/include \
    -I$(PORT) \
    -I$(PORT)/utils

# ── Compiler flags ─────────────────────────────────────────────────────────────
# -Wall -Wextra on our own code; vendored kernel compiled without -Werror.
# -pthread required by the FreeRTOS POSIX simulator port.
CFLAGS := -std=gnu11 -O2 -g -Wall -Wextra $(INCLUDES) -pthread

# ── Linker flags — pthreads only; NO libssl / NO libcrypto ───────────────────
LDFLAGS := -pthread

# ── FreeRTOS minimal kernel (static-alloc: NO heap_*.c, NO timers.c) ──────────
KERNEL_SRC := \
    $(KERNEL)/tasks.c \
    $(KERNEL)/queue.c \
    $(KERNEL)/list.c \
    $(PORT)/port.c \
    $(PORT)/utils/wait_for_event.c

KERNEL_OBJ := $(patsubst %.c,$(BUILD)/%.o,$(KERNEL_SRC))

# ── Guardian Posse governance source ─────────────────────────────────────────
GP_SRC   := src/gp_sha256.c src/gp_nc2.c src/gp_crta.c
DEMO_SRC := demo/gp_rtos_demo.c

BIN := $(BUILD)/gp_rtos_demo

# ── Phony targets ─────────────────────────────────────────────────────────────
.PHONY: all run arm-check clean

all: $(BIN)

# Build kernel objects (vendored — suppress extra warnings with -w)
$(BUILD)/%.o: %.c
	@mkdir -p $(dir $@)
	$(CC) -std=gnu11 -O2 -g -w $(INCLUDES) -pthread -c $< -o $@

# Link the demo binary
$(BIN): $(KERNEL_OBJ) $(GP_SRC) $(DEMO_SRC)
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) $(GP_SRC) $(DEMO_SRC) $(KERNEL_OBJ) -o $@ $(LDFLAGS)

# Build and run — writes JSON to stdout, human summary to stderr
run: $(BIN)
	./$(BIN) > $(BUILD)/gp-rtos-run.json
	@echo ""
	@echo "[gp-rtos-harness] Receipt output: $(BUILD)/gp-rtos-run.json"

# ARM cross-compile check (compile-only — catches aarch64 portability issues)
arm-check:
	@if command -v aarch64-linux-gnu-gcc > /dev/null 2>&1; then \
	    echo "[arm-check] aarch64-linux-gnu-gcc found — compile-checking NC2 + CRTA + SHA-256"; \
	    aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) -c src/gp_sha256.c -o /dev/null && \
	    aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) -c src/gp_nc2.c    -o /dev/null && \
	    aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) -c src/gp_crta.c   -o /dev/null && \
	    echo "[arm-check] PASS — NC2-LZ77 + CRTA + SHA-256 compile clean for aarch64 (Raspberry Pi)"; \
	else \
	    echo "[arm-check] aarch64-linux-gnu-gcc not found."; \
	    echo "  Install:   sudo apt-get install -y gcc-aarch64-linux-gnu"; \
	    echo "  On Pi natively: make run  (native aarch64 — no cross-compiler needed)"; \
	fi

clean:
	rm -rf $(BUILD)
