# Makefile — AtomBeam codec/gate harness for VxWorks 7
#
# Two distinct target families:
#
#  structural   GCC compile with stub VxWorks headers (VXWORKS_STUB_MODE).
#               Proves the harness layer and freestanding codec core type-check
#               and link without a licensed Wind River Workbench install.
#               Runs on the build host. This is what CI/CD gates on.
#
#  (real build) See ../atombeam-codec-harness/vxworks/{dkm,rtp}/Makefile for
#               the real `wr-cc` DKM/RTP build profiles. Those fail loudly if
#               WIND_BASE is unset — they are not duplicated here.
#
# STRICT-HONESTY:
#   "structural" passing proves COMPILE-TIME correctness of the integration
#   layer against a VxWorks-shaped task/msgQ model. It does NOT prove runtime
#   correctness on target, timing, stack usage, or any DO-178C Level B / IEC
#   61508 SIL 3 qualification claim.

CXX         := g++
STD         := c++17
BUILD       := build
NATIVE_ROOT := ../atombeam-codec-harness

INC := -Iinclude \
       -I$(NATIVE_ROOT)/include

STRUCT_FLAGS := -std=$(STD) $(INC) \
	        -DVXWORKS_STUB_MODE \
	        -O2 -Wall -Wextra -Werror -pedantic-errors \
	        -Wno-unused-parameter

FREESTANDING_FLAGS := -std=$(STD) \
	              -I$(NATIVE_ROOT)/include \
	              -O2 -ffreestanding -fno-exceptions \
	              -fno-rtti -fno-threadsafe-statics -fno-stack-protector \
	              -Wall -Wextra -Werror -pedantic-errors

.PHONY: all structural freestanding run clean help

all: structural

$(BUILD):
	mkdir -p $(BUILD)

# ── Structural compile check (GCC + stubs) ────────────────────────────────────
$(BUILD)/abcodec_struct.o: $(NATIVE_ROOT)/src/abcodec.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/abgate_struct.o: $(NATIVE_ROOT)/src/abgate.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/ab_vxworks_harness.o: src/ab_vxworks_harness.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/ab_vxworks_check: \
    $(BUILD)/ab_vxworks_harness.o \
    $(BUILD)/abcodec_struct.o \
    $(BUILD)/abgate_struct.o
	$(CXX) $(STRUCT_FLAGS) $^ -o $@

structural: $(BUILD)/ab_vxworks_check
	@echo ""
	@echo "=== VxWorks 7 structural compile: PASS ==="
	@echo "    GCC + stub VxWorks headers — no Wind River toolchain required."
	@echo "    See PORT_NOTES.md for what this proves and what it does not."
	@echo ""

run: $(BUILD)/ab_vxworks_check
	./$(BUILD)/ab_vxworks_check

# ── Freestanding gate (codec core — no VxWorks headers needed) ────────────────
freestanding: | $(BUILD)
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abcodec.cpp \
	    -o $(BUILD)/abcodec.vxworks.fs.o
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abgate.cpp \
	    -o $(BUILD)/abgate.vxworks.fs.o
	@echo "=== Freestanding portability gate: PASS (VxWorks target profile) ==="

clean:
	rm -rf $(BUILD)

help:
	@echo "Targets:"
	@echo "  structural   GCC + stub headers (default) — no Wind River toolchain required"
	@echo "  freestanding Freestanding portability gate for VxWorks target"
	@echo "  run          Run the structural binary"
	@echo "  clean        Remove build artefacts"
