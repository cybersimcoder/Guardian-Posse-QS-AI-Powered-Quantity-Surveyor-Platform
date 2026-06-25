# AtomBeam reference codec verification harness.
#
# The CORE (src/abcodec.cpp) is the OS-independent portability boundary and is also
# compiled under freestanding strict-conformance flags as a portability gate. The
# HARNESS (harness/) is a hosted test driver.

CXX        ?= g++
STD        ?= c++17
INC        := -Iinclude
BUILD      := build

# Hosted build (for the test driver that links the core).
HOSTED_FLAGS := -std=$(STD) $(INC) -O2 -Wall -Wextra -Werror -pedantic-errors

# Freestanding strict gate: proves the core has no hidden OS/stdlib runtime
# dependency at the portability boundary.
FREESTANDING_FLAGS := -std=$(STD) $(INC) -O2 -ffreestanding -fno-exceptions \
  -fno-rtti -fno-threadsafe-statics -fno-stack-protector -Wall -Wextra -Werror -pedantic-errors

.PHONY: all binaries harness core-freestanding gate clean

all: binaries

$(BUILD):
	mkdir -p $(BUILD)

# Hosted core objects + harness binary. The harness links BOTH cores: the codec
# (abcodec) and the freestanding edge gate (abgate).
$(BUILD)/abcodec.o: src/abcodec.cpp include/abcodec/abcodec.hpp | $(BUILD)
	$(CXX) $(HOSTED_FLAGS) -c src/abcodec.cpp -o $@

$(BUILD)/abgate.o: src/abgate.cpp include/abgate/abgate.hpp | $(BUILD)
	$(CXX) $(HOSTED_FLAGS) -c src/abgate.cpp -o $@

$(BUILD)/abharness: harness/harness_main.cpp $(BUILD)/abcodec.o $(BUILD)/abgate.o | $(BUILD)
	$(CXX) $(HOSTED_FLAGS) harness/harness_main.cpp $(BUILD)/abcodec.o $(BUILD)/abgate.o -o $@

binaries: $(BUILD)/abharness

harness: binaries
	./$(BUILD)/abharness

# Freestanding strict-conformance compile of BOTH cores (portability gate).
core-freestanding: | $(BUILD)
	$(CXX) $(FREESTANDING_FLAGS) -c src/abcodec.cpp -o $(BUILD)/abcodec.fs.o
	$(CXX) $(FREESTANDING_FLAGS) -c src/abgate.cpp -o $(BUILD)/abgate.fs.o

# Full gate: static portability checks + harness, assembled into one JSON report.
gate: | $(BUILD)
	./tools/run_gate.sh

clean:
	rm -rf $(BUILD)
