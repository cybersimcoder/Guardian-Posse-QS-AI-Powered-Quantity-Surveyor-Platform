# Makefile — FreeRTOS Neurpac telemetry demonstrator (GCC/POSIX simulator port).
#
# Plain make + gcc/g++ + pthreads only. NO cmake, NO clang. This builds and runs the
# REAL FreeRTOS scheduler on the BUILD HOST via the GCC/POSIX ("Linux simulator")
# port. It is NOT execution on target hardware, NOT a WCET/footprint proof, and NOT
# certification. See README.md and PORT_NOTES.md for the full honesty boundary.

CC        ?= gcc
CXX       ?= g++
BUILD     := build

KERNEL    := kernel
PORT      := $(KERNEL)/portable/ThirdParty/GCC/Posix
CORE_INC  := ../include

INCLUDES  := -I. -I$(KERNEL)/include -I$(PORT) -I$(PORT)/utils \
             -Iinclude -I$(CORE_INC)

# The GCC/POSIX port needs pthreads. Warnings are on but NOT -Werror for the vendored
# kernel (upstream code we do not modify); our own layer is compiled -Wall -Wextra.
CFLAGS    := -std=gnu11 -O2 -g -Wall $(INCLUDES) -pthread
CXXFLAGS  := -std=gnu++17 -O2 -g -Wall -Wextra $(INCLUDES) -pthread
LDFLAGS   := -pthread

KERNEL_SRC := \
  $(KERNEL)/tasks.c \
  $(KERNEL)/queue.c \
  $(KERNEL)/list.c \
  $(KERNEL)/timers.c \
  $(KERNEL)/event_groups.c \
  $(KERNEL)/stream_buffer.c \
  $(KERNEL)/portable/MemMang/heap_4.c \
  $(PORT)/port.c \
  $(PORT)/utils/wait_for_event.c

KERNEL_OBJ := $(patsubst %.c,$(BUILD)/%.o,$(KERNEL_SRC))

# The codec/gate cores are the freestanding, UNMODIFIED boundary — compiled here only
# to link the demonstrator (their freestanding gate lives in ../ `make gate`).
CORE_SRC   := ../src/abcodec.cpp ../src/abgate.cpp
BACKEND_SRC := src/neurpac_codec_ref.cpp
DEMO_SRC   := demo/telemetry_demo.cpp

BIN := $(BUILD)/telemetry_demo

# --- SafeRTOS-SUBSET static-allocation RUN (POSIX simulator) ---------------------
# Builds and runs the SafeRTOS-safe integration source ITSELF (freertos/safertos/
# telemetry_safertos.cpp) under the SAME real FreeRTOS scheduler (GCC/POSIX port),
# but configured for STATIC allocation only via safertos/FreeRTOSConfig.h
# (configSUPPORT_DYNAMIC_ALLOCATION 0): xTaskCreateStatic / xQueueCreateStatic over
# caller-owned buffers, NO kernel heap (heap_*.c is deliberately NOT linked), NO
# software timers (timers.c NOT linked), NO vTaskDelete. This proves the subset
# version actually round-trips telemetry and exercises the edge gate under a real
# scheduler — a portability precondition. Still NOT SafeRTOS, NOT on-target, NOT
# WCET, NOT certification; the POSIX port's own thread plumbing uses host libc.
#
# The safertos config path is placed FIRST so safertos/FreeRTOSConfig.h wins over
# the dynamic-allocation config in this directory, and kernel objects are compiled
# into a SEPARATE tree ($(BUILD)/safertos) so they never mix with the demo objects.
SR_DIR      := safertos
SR_BUILD    := $(BUILD)/safertos
SR_INC      := -I$(SR_DIR) -I$(KERNEL)/include -I$(PORT) -I$(PORT)/utils \
               -Iinclude -I$(CORE_INC)
SR_CFLAGS   := -std=gnu11 -O2 -g -Wall $(SR_INC) -pthread
SR_CXXFLAGS := -std=gnu++17 -O2 -g -Wall -Wextra $(SR_INC) -pthread

# Static build: core kernel + POSIX port ONLY. No heap_*.c, no timers.c,
# no event_groups.c, no stream_buffer.c.
SR_KERNEL_SRC := \
  $(KERNEL)/tasks.c \
  $(KERNEL)/queue.c \
  $(KERNEL)/list.c \
  $(PORT)/port.c \
  $(PORT)/utils/wait_for_event.c
SR_KERNEL_OBJ := $(patsubst %.c,$(SR_BUILD)/%.o,$(SR_KERNEL_SRC))

SR_SRC := $(SR_DIR)/telemetry_safertos.cpp
SR_BIN := $(SR_BUILD)/telemetry_safertos

.PHONY: all run run-san safertos-run safertos-run-san clean
all: $(BIN)

$(BUILD)/%.o: %.c
        @mkdir -p $(dir $@)
        $(CC) $(CFLAGS) -c $< -o $@

$(BIN): $(KERNEL_OBJ) $(CORE_SRC) $(BACKEND_SRC) $(DEMO_SRC)
        @mkdir -p $(BUILD)
        $(CXX) $(CXXFLAGS) $(DEMO_SRC) $(BACKEND_SRC) $(CORE_SRC) $(KERNEL_OBJ) -o $@ $(LDFLAGS)

# Build + run the demonstrator. Writes the JSON run record to build/freertos-run.json
# and prints a human summary to stderr. Exit code is the demonstrator's pass/fail.
run: $(BIN)
        ./$(BIN) > $(BUILD)/freertos-run.json

# --- Sanitizer-clean RUN of the FreeRTOS demonstrator (ASan+UBSan) ----------------
# The correctness harness (../harness) is sanitizer-checked, but that only proves
# the OS-independent codec/gate CORES are memory/UB-clean; it says nothing about the
# RTOS INTEGRATION layer itself (tasks, queue plumbing, static message buffers) in
# telemetry_demo.cpp. This target builds the SAME demonstrator + kernel objects with
# -fsanitize=address,undefined (no-recover) into a separate object tree so it never
# mixes with the plain build, and runs it under the real FreeRTOS scheduler. Leak
# detection is disabled (sandbox cannot ptrace); scope is memory errors + UB, not
# leaks. Still NOT on-target, NOT WCET, NOT certification — see honesty banner above.
SAN_BUILD    := $(BUILD)/san
SAN_CFLAGS   := -std=gnu11 -O1 -g -fno-omit-frame-pointer -Wall $(INCLUDES) -pthread \
                -fsanitize=address,undefined -fno-sanitize-recover=all
SAN_CXXFLAGS := -std=gnu++17 -O1 -g -fno-omit-frame-pointer -Wall -Wextra $(INCLUDES) -pthread \
                -fsanitize=address,undefined -fno-sanitize-recover=all
SAN_LDFLAGS  := -pthread -fsanitize=address,undefined

SAN_KERNEL_OBJ := $(patsubst %.c,$(SAN_BUILD)/%.o,$(KERNEL_SRC))
SAN_BIN := $(SAN_BUILD)/telemetry_demo

$(SAN_BUILD)/%.o: %.c
        @mkdir -p $(dir $@)
        $(CC) $(SAN_CFLAGS) -c $< -o $@

$(SAN_BIN): $(SAN_KERNEL_OBJ) $(CORE_SRC) $(BACKEND_SRC) $(DEMO_SRC)
        @mkdir -p $(SAN_BUILD)
        $(CXX) $(SAN_CXXFLAGS) $(DEMO_SRC) $(BACKEND_SRC) $(CORE_SRC) $(SAN_KERNEL_OBJ) -o $@ $(SAN_LDFLAGS)

# Writes the JSON run record to build/freertos-run-san.json and any ASan/UBSan
# diagnostics to build/freertos-run-san.err.log (empty log == clean).
run-san: $(SAN_BIN)
        ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1 ./$(SAN_BIN) \
          > $(BUILD)/freertos-run-san.json 2> $(BUILD)/freertos-run-san.err.log

# Static-allocation kernel objects (compiled against safertos/FreeRTOSConfig.h). GNU
# make prefers this longer-prefix pattern (shorter stem) over the $(BUILD)/%.o rule.
$(SR_BUILD)/%.o: %.c
        @mkdir -p $(dir $@)
        $(CC) $(SR_CFLAGS) -c $< -o $@

$(SR_BIN): $(SR_KERNEL_OBJ) $(CORE_SRC) $(BACKEND_SRC) $(SR_SRC)
        @mkdir -p $(SR_BUILD)
        $(CXX) $(SR_CXXFLAGS) $(SR_SRC) $(BACKEND_SRC) $(CORE_SRC) $(SR_KERNEL_OBJ) -o $@ $(LDFLAGS)

# Build + run the SafeRTOS-subset static-allocation demonstrator. Writes the JSON
# run record to build/safertos-run.json; exit code is the demonstrator's pass/fail.
safertos-run: $(SR_BIN)
        ./$(SR_BIN) > $(BUILD)/safertos-run.json

# --- Sanitizer-clean RUN of the SafeRTOS-subset static-allocation demonstrator ----
# Same rationale as run-san above, applied to the STATIC-ALLOCATION integration:
# proves the static task/queue plumbing (no kernel heap, no timers) is memory/UB
# clean on this host, not merely that it round-trips. Separate object tree so it
# never mixes with the plain safertos-run build or the dynamic demo's sanitizer tree.
SR_SAN_BUILD    := $(BUILD)/safertos-san
SR_SAN_CFLAGS   := -std=gnu11 -O1 -g -fno-omit-frame-pointer -Wall $(SR_INC) -pthread \
                   -fsanitize=address,undefined -fno-sanitize-recover=all
SR_SAN_CXXFLAGS := -std=gnu++17 -O1 -g -fno-omit-frame-pointer -Wall -Wextra $(SR_INC) -pthread \
                   -fsanitize=address,undefined -fno-sanitize-recover=all
SR_SAN_LDFLAGS  := -pthread -fsanitize=address,undefined

SR_SAN_KERNEL_OBJ := $(patsubst %.c,$(SR_SAN_BUILD)/%.o,$(SR_KERNEL_SRC))
SR_SAN_BIN := $(SR_SAN_BUILD)/telemetry_safertos

$(SR_SAN_BUILD)/%.o: %.c
        @mkdir -p $(dir $@)
        $(CC) $(SR_SAN_CFLAGS) -c $< -o $@

$(SR_SAN_BIN): $(SR_SAN_KERNEL_OBJ) $(CORE_SRC) $(BACKEND_SRC) $(SR_SRC)
        @mkdir -p $(SR_SAN_BUILD)
        $(CXX) $(SR_SAN_CXXFLAGS) $(SR_SRC) $(BACKEND_SRC) $(CORE_SRC) $(SR_SAN_KERNEL_OBJ) -o $@ $(SR_SAN_LDFLAGS)

# Writes the JSON run record to build/safertos-run-san.json and any ASan/UBSan
# diagnostics to build/safertos-run-san.err.log (empty log == clean).
safertos-run-san: $(SR_SAN_BIN)
        ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1 ./$(SR_SAN_BIN) \
          > $(BUILD)/safertos-run-san.json 2> $(BUILD)/safertos-run-san.err.log

clean:
        rm -rf $(BUILD)
