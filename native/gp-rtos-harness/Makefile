# Makefile — GP-RTOS Native Governance Harness (static allocation)
# Guardian Posse · FAM-GR GP-#629–#632 + FAM-NL GP-#637–#640
#              + FAM-C2 GP-#641–#644 + FAM-AW GP-#645–#648
#
# Guardian Posse governance code with a separately vendored MIT FreeRTOS kernel.
# Builds: NC2-LZ77 · CRTA chain · RTOS-Agnostic Wrapper · FreeRTOS POSIX demo
# No libssl, no OpenSSL, no third-party libs.
#
# Prerequisites (Debian/Ubuntu/Raspberry Pi OS):
#   sudo apt-get install -y gcc make
#   (That's it — no libssl-dev needed)
#
# Targets:
#   make            — build the governance demo binary
#   make run        — build and run (JSON receipts → build/gp-rtos-run.json)
#   make wrap-check — compile FAM-AW wrapper against stub (no FreeRTOS needed)
#   make arm-check  — verify all sources compile for aarch64 (Pi cross-compile)
#   make clean      — remove build artefacts

CC    ?= gcc
BUILD := build
GP_HEADERS := FreeRTOSConfig.h $(wildcard include/*.h)

# ── FreeRTOS kernel (brand-neutral vendored third-party source — MIT) ─────────
KERNEL := ../vendor/freertos-kernel
PORT   := $(KERNEL)/portable/ThirdParty/GCC/Posix
GP_HEADERS += $(wildcard $(KERNEL)/include/*.h $(PORT)/*.h $(PORT)/utils/*.h)

# ── Include paths ──────────────────────────────────────────────────────────────
INCLUDES := \
	-I. \
	-Iinclude \
	-I$(KERNEL)/include \
	-I$(PORT) \
	-I$(PORT)/utils

# ── Compiler flags ─────────────────────────────────────────────────────────────
# -Wall -Wextra on our own code; vendored kernel compiled without -Werror.
# -pthread required by the FreeRTOS POSIX simulator port.
CFLAGS  := -std=gnu11 -O2 -g -Wall -Wextra $(INCLUDES) -pthread
LDFLAGS := -pthread

# ── FreeRTOS minimal kernel (static-alloc: NO heap_*.c, NO timers.c) ──────────
KERNEL_SRC := \
	$(KERNEL)/tasks.c \
	$(KERNEL)/queue.c \
	$(KERNEL)/list.c \
	$(PORT)/port.c \
	$(PORT)/utils/wait_for_event.c

# ── Guardian Posse governance source ──────────────────────────────────────────
GP_SRC   := src/gp_sha256.c src/gp_nc2.c src/gp_crta.c src/gp_governance.c src/gp_rtos_wrap.c
DEMO_SRC := demo/gp_rtos_demo.c
SERVICE_SRC := service/gp_rtos_service.c

BIN := $(BUILD)/gp_rtos_demo
SERVICE_BIN := $(BUILD)/gp_rtos_service

# ── Phony targets ──────────────────────────────────────────────────────────────
.PHONY: all run run-demo seal-test test service wrap-check arm-check clean

all: $(BIN)

# Link the demo binary
$(BIN): $(KERNEL_SRC) $(GP_SRC) $(DEMO_SRC) $(GP_HEADERS)
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) $(GP_SRC) $(DEMO_SRC) $(KERNEL_SRC) -o $@ $(LDFLAGS)

# Long-lived, non-admitting host candidate. Not a production governance adapter.
service: $(SERVICE_BIN)

$(SERVICE_BIN): $(KERNEL_SRC) src/gp_nc2.c src/gp_sha256.c $(SERVICE_SRC) $(GP_HEADERS)
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) src/gp_nc2.c src/gp_sha256.c $(SERVICE_SRC) $(KERNEL_SRC) -o $@ $(LDFLAGS)

# Build and run — JSON receipts to stdout, human log to stderr.
# Needs GP_CRTA_HMAC_KEY_HEX; the program refuses to sign without it.
run: $(BIN)
	$(BIN) > $(BUILD)/gp-rtos-run.json
	@echo ""
	@echo "[gp-rtos-harness] Receipt output: $(BUILD)/gp-rtos-run.json"

# Same run with the public demo key. Receipts are NOT authentic.
run-demo: $(BIN)
	GP_CRTA_HMAC_KEY_HEX= GP_CRTA_ALLOW_DEMO_KEY=1 $(BIN) > $(BUILD)/gp-rtos-run.json
	@echo "[gp-rtos-harness] DEMO receipts: $(BUILD)/gp-rtos-run.json"

# YubiKey seal signing, tested with a stand-in key (no hardware needed)
seal-test: $(BIN)
	GP_DEMO_BIN=$(abspath $(BIN)) node --test seal/gp-seal.test.mjs

# Failure, tamper and fuzz tests, with memory and undefined-behaviour checks
SAN := -fsanitize=address,undefined -fno-sanitize-recover=all
test:
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) $(SAN) src/gp_sha256.c src/gp_nc2.c src/gp_crta.c src/gp_governance.c tests/gp_governance_test.c -o $(BUILD)/gp_governance_test $(LDFLAGS) $(SAN)
	ASAN_OPTIONS=detect_leaks=0 $(BUILD)/gp_governance_test
	$(CC) $(CFLAGS) $(SAN) -DGP_FAULT_INJECTION $(GP_SRC) $(DEMO_SRC) $(KERNEL_SRC) -o $(BUILD)/gp_rtos_demo_faults $(LDFLAGS) $(SAN)
	sh tests/fault_runs.sh $(BUILD)/gp_rtos_demo_faults

# FAM-AW wrapper stub compile — no FreeRTOS headers required
wrap-check:
	@echo "[wrap-check] Compiling FAM-AW wrapper against stub backend..."
	@mkdir -p $(BUILD)
	$(CC) -std=gnu11 -O2 -g -Wall -Wextra $(INCLUDES) \
		-DGP_RTOS_BACKEND_STUB \
	-c src/gp_rtos_wrap.c -o $(BUILD)/gp_rtos_wrap_stub.o
	@echo "[wrap-check] PASS — gp_rtos_wrap.c compiles clean (stub backend, no FreeRTOS required)"

# ARM cross-compile check (compile-only — catches aarch64 portability issues)
arm-check:
	@if command -v aarch64-linux-gnu-gcc > /dev/null 2>&1; then \
		echo "[arm-check] aarch64-linux-gnu-gcc found — checking all GP sources"; \
		aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) \
			-c src/gp_sha256.c -o /dev/null && \
		aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) \
			-c src/gp_nc2.c -o /dev/null && \
		aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) \
			-c src/gp_crta.c -o /dev/null && \
		aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) \
			-c src/gp_governance.c -o /dev/null && \
		aarch64-linux-gnu-gcc -std=gnu11 -O2 -g $(INCLUDES) \
			-DGP_RTOS_BACKEND_STUB \
			-c src/gp_rtos_wrap.c -o /dev/null && \
		echo "[arm-check] PASS — NC2-LZ77 + CRTA + SHA-256 + FAM-AW wrapper compile clean for aarch64"; \
	else \
		echo "[arm-check] aarch64-linux-gnu-gcc not found."; \
		echo "  Install:   sudo apt-get install -y gcc-aarch64-linux-gnu"; \
		echo "  On Pi natively: make run  (native aarch64, no cross-compiler needed)"; \
	exit 2; \
	fi

clean:
	rm -rf $(BUILD)
