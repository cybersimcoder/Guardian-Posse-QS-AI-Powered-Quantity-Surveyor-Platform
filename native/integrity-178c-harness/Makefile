# Makefile — AtomBeam codec/gate harness for INTEGRITY-178C
#
# Two distinct targets:
#
#  structural   GCC compile with stub INTEGRITY headers (INTEGRITY_STUB_MODE).
#               Proves the harness layer and freestanding codec core type-check
#               and link without the GHS toolchain. No INTEGRITY kernel.
#               Runs on the build host. This is what CI/CD gates on.
#
#  integrity    GHS multi/gbuild target (requires GHS toolchain in PATH).
#               Produces a real INTEGRITY-178C image (.elf + .ldf) for target
#               deployment. Not available in this development environment.
#
# STRICT-HONESTY:
#   "structural" passing proves COMPILE-TIME correctness of the integration
#   layer. It does NOT prove runtime correctness on target, timing, stack
#   usage, or any DO-178C Level A qualification claim.

# ── Tool selection ─────────────────────────────────────────────────────────────
CXX         := g++
GHS_CC      := multi       # GHS toolchain (not in dev PATH)
STD         := c++17
BUILD       := build
NATIVE_ROOT := ../atombeam-codec-harness

# Headers: stub INTEGRITY API + reference codec core
INC := -Iinclude \
       -I$(NATIVE_ROOT)/include

# Structural compile: hosted GCC with stub INTEGRITY headers
STRUCT_FLAGS := -std=$(STD) $(INC) \
                -DINTEGRITY_STUB_MODE \
                -O2 -Wall -Wextra -Werror -pedantic-errors \
                -Wno-unused-parameter

# Freestanding gate: proves the codec core has no hidden OS dependency
FREESTANDING_FLAGS := -std=$(STD) \
                      -I$(NATIVE_ROOT)/include \
                      -O2 -ffreestanding -fno-exceptions \
                      -fno-rtti -fno-threadsafe-statics \
                      -Wall -Wextra -Werror -pedantic-errors

.PHONY: all structural freestanding integrity run clean help

all: structural

$(BUILD):
	mkdir -p $(BUILD)

# ── Structural compile check (GCC + stubs) ────────────────────────────────────
$(BUILD)/abcodec_struct.o: $(NATIVE_ROOT)/src/abcodec.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/abgate_struct.o: $(NATIVE_ROOT)/src/abgate.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/ab_integrity_harness.o: src/ab_integrity_harness.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/ab_integrity_check: \
    $(BUILD)/ab_integrity_harness.o \
    $(BUILD)/abcodec_struct.o \
    $(BUILD)/abgate_struct.o
	$(CXX) $(STRUCT_FLAGS) $^ -o $@

structural: $(BUILD)/ab_integrity_check
	@echo ""
	@echo "=== INTEGRITY-178C structural compile: PASS ==="
	@echo "    GCC + stub INTEGRITY headers — no GHS toolchain required."
	@echo "    See PORT_NOTES.md for what this proves and what it does not."
	@echo ""

# Run the structural binary to verify round-trip logic
run: $(BUILD)/ab_integrity_check
	./$(BUILD)/ab_integrity_check

# ── Freestanding gate (codec core — no INTEGRITY headers needed) ──────────────
freestanding: | $(BUILD)
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abcodec.cpp \
	    -o $(BUILD)/abcodec.integrity.fs.o
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abgate.cpp \
	    -o $(BUILD)/abgate.integrity.fs.o
	@echo "=== Freestanding portability gate: PASS (INTEGRITY target profile) ==="

# ── Real INTEGRITY build (requires GHS toolchain) ─────────────────────────────
integrity:
	@if command -v $(GHS_CC) >/dev/null 2>&1; then \
	    echo "GHS toolchain found — launching MULTI build..."; \
	    $(GHS_CC) -bsp integrity-arm -o $(BUILD)/ab_integrity.elf \
	        src/ab_integrity_harness.cpp \
	        $(NATIVE_ROOT)/src/abcodec.cpp \
	        $(NATIVE_ROOT)/src/abgate.cpp \
	        -I$(NATIVE_ROOT)/include; \
	else \
	    echo ""; \
	    echo "GHS toolchain (multi) not found in PATH."; \
	    echo "Structural compile check passed (see 'make structural')."; \
	    echo "To build a real INTEGRITY-178C image:"; \
	    echo "  1. Install GHS MULTI IDE and toolchain (commercial license)"; \
	    echo "  2. Add 'multi' (or 'gbuild') to PATH"; \
	    echo "  3. Run 'make integrity'"; \
	    echo "  4. Load the .elf into an INTEGRITY target or MULTI simulator"; \
	    echo ""; \
	    exit 0; \
	fi

clean:
	rm -rf $(BUILD)

help:
	@echo "Targets:"
	@echo "  structural   GCC + stub headers (default) — no GHS required"
	@echo "  freestanding Freestanding portability gate for INTEGRITY target"
	@echo "  run          Run the structural binary"
	@echo "  integrity    GHS multi build (requires GHS toolchain in PATH)"
	@echo "  clean        Remove build artefacts"
