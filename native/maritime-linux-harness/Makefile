# Makefile — AtomBeam codec harness for embedded Linux (maritime AIS edge)
#
#  run    Real GCC + real glibc pthread build. No stub headers, no licensed
#         toolchain — "embedded Linux" is not a closed platform, so this
#         builds and RUNS against the same pthread implementation a
#         shipboard embedded-Linux board would use. This is what CI/CD
#         gates on.
#
# STRICT-HONESTY:
#   A passing run proves the ingest-thread -> ring-buffer -> codec-thread
#   integration layer compiles, links, and round-trips correctly under real
#   POSIX preemptive scheduling. It does NOT prove anything about the
#   specific shipboard board, its BSP/kernel config, its real AIS/NMEA-0183
#   receiver driver, timing (WCET), footprint, type approval, cyber-
#   resilience findings, a SIL, or a Navy ATO. See PORT_NOTES.md.

CXX         := g++
STD         := c++17
BUILD       := build
NATIVE_ROOT := ../atombeam-codec-harness

INC := -I$(NATIVE_ROOT)/include

RUN_FLAGS := -std=$(STD) $(INC) \
             -O2 -Wall -Wextra -Werror -pedantic-errors \
             -pthread

FREESTANDING_FLAGS := -std=$(STD) \
                      -I$(NATIVE_ROOT)/include \
                      -O2 -ffreestanding -fno-exceptions \
                      -fno-rtti -fno-threadsafe-statics -fno-stack-protector \
                      -Wall -Wextra -Werror -pedantic-errors

.PHONY: all run freestanding clean help

all: run

$(BUILD):
	mkdir -p $(BUILD)

# ── Real POSIX build (GCC + glibc pthread, no stubs) ──────────────────────
$(BUILD)/abcodec.o: $(NATIVE_ROOT)/src/abcodec.cpp | $(BUILD)
	$(CXX) $(RUN_FLAGS) -c $< -o $@

$(BUILD)/abgate.o: $(NATIVE_ROOT)/src/abgate.cpp | $(BUILD)
	$(CXX) $(RUN_FLAGS) -c $< -o $@

$(BUILD)/ab_maritime_harness.o: src/ab_maritime_harness.cpp | $(BUILD)
	$(CXX) $(RUN_FLAGS) -c $< -o $@

$(BUILD)/ab_maritime_check: \
    $(BUILD)/ab_maritime_harness.o \
    $(BUILD)/abcodec.o \
    $(BUILD)/abgate.o
	$(CXX) $(RUN_FLAGS) $^ -o $@

run: $(BUILD)/ab_maritime_check
	@echo ""
	@echo "=== Embedded-Linux (maritime AIS) pthread harness ==="
	@./$(BUILD)/ab_maritime_check
	@echo ""
	@echo "See PORT_NOTES.md for what this proves and what it does not."

# ── Freestanding gate (codec core — no pthread needed) ────────────────────
freestanding: | $(BUILD)
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abcodec.cpp \
	    -o $(BUILD)/abcodec.maritime.fs.o
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abgate.cpp \
	    -o $(BUILD)/abgate.maritime.fs.o
	@echo "=== Freestanding portability gate: PASS (maritime embedded-Linux target profile) ==="

clean:
	rm -rf $(BUILD)

help:
	@echo "Targets:"
	@echo "  run          Real GCC + glibc pthread build and run (default) — no stub headers"
	@echo "  freestanding Freestanding portability gate for the maritime target profile"
	@echo "  clean        Remove build artefacts"
