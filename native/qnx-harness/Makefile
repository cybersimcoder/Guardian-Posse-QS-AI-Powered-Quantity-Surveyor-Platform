# Makefile — AtomBeam codec/gate harness for QNX Neutrino
#
#  structural   GCC compile with stub Neutrino headers (QNX_STUB_MODE).
#               Proves the harness layer and freestanding codec core type-check
#               and link without a licensed QNX SDP / `qcc` toolchain.
#               Runs on the build host. This is what CI/CD gates on.
#
# There is no real `qcc` build target here (unlike VxWorks, which has real
# DKM/RTP wr-cc templates) — no QNX SDP license or target BSP exists in this
# repo. A real port would add one following the same shape as
# ../atombeam-codec-harness/vxworks/{dkm,rtp}/Makefile.
#
# STRICT-HONESTY:
#   "structural" passing proves COMPILE-TIME correctness of the integration
#   layer against a QNX-shaped message-passing model, using a STUB in-process
#   transport (not the kernel's real zero-copy IPC). It does NOT prove
#   runtime correctness on target, timing, footprint, or any certification
#   claim (QNX OS for Safety's own IEC 61508 SIL 3 / ISO 26262 ASIL D kernel
#   certification is QNX's, not AtomBeam's).

CXX         := g++
STD         := c++17
BUILD       := build
NATIVE_ROOT := ../atombeam-codec-harness

INC := -Iinclude \
       -I$(NATIVE_ROOT)/include

STRUCT_FLAGS := -std=$(STD) $(INC) \
	        -DQNX_STUB_MODE \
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

$(BUILD)/ab_qnx_harness.o: src/ab_qnx_harness.cpp | $(BUILD)
	$(CXX) $(STRUCT_FLAGS) -c $< -o $@

$(BUILD)/ab_qnx_check: \
    $(BUILD)/ab_qnx_harness.o \
    $(BUILD)/abcodec_struct.o \
    $(BUILD)/abgate_struct.o
	$(CXX) $(STRUCT_FLAGS) $^ -o $@

structural: $(BUILD)/ab_qnx_check
	@echo ""
	@echo "=== QNX Neutrino structural compile: PASS ==="
	@echo "    GCC + stub Neutrino headers — no QNX SDP toolchain required."
	@echo "    See PORT_NOTES.md for what this proves and what it does not."
	@echo ""

run: $(BUILD)/ab_qnx_check
	./$(BUILD)/ab_qnx_check

# ── Freestanding gate (codec core — no Neutrino headers needed) ───────────────
freestanding: | $(BUILD)
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abcodec.cpp \
	    -o $(BUILD)/abcodec.qnx.fs.o
	$(CXX) $(FREESTANDING_FLAGS) -c $(NATIVE_ROOT)/src/abgate.cpp \
	    -o $(BUILD)/abgate.qnx.fs.o
	@echo "=== Freestanding portability gate: PASS (QNX target profile) ==="

clean:
	rm -rf $(BUILD)

help:
	@echo "Targets:"
	@echo "  structural   GCC + stub headers (default) — no QNX SDP toolchain required"
	@echo "  freestanding Freestanding portability gate for QNX target"
	@echo "  run          Run the structural binary"
	@echo "  clean        Remove build artefacts"
