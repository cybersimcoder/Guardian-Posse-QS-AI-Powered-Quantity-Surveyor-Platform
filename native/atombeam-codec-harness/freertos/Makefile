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

.PHONY: all run clean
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

clean:
	rm -rf $(BUILD)
