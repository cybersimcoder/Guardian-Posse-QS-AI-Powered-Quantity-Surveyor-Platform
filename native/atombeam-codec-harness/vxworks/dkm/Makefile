# VxWorks DKM (Downloadable Kernel Module) build profile — TEMPLATE ONLY.
#
# This does NOT build in this repo: it requires a licensed Wind River Workbench
# install and a VxWorks Source Build (VSB) for the target BSP. It is committed as
# a reviewable scaffold for the "VxWorks build profile" stage of the drones
# pipeline. The codec core it compiles is the SAME freestanding core that
# `make gate` (in ../..) proves OS-independent on the build host.
#
# Usage on a licensed host:
#   export WIND_BASE=/opt/windriver/vxworks
#   export WIND_CC_SYSROOT=$WIND_BASE/<vsb-for-your-bsp>
#   make            # produces abcodec_dkm.out (a .out kernel object)
#
# Honesty: an unconfigured WIND_BASE fails loudly — a missing toolchain must
# never look like a successful build.

WIND_BASE        ?=
WIND_CC_SYSROOT  ?=

ifeq ($(strip $(WIND_BASE)),)
$(error WIND_BASE is not set. This template needs a licensed Wind River install; \
        it is not buildable in this repository.)
endif

# Wind River cross-compiler driver.
CXX        := wr-cc
# Repo-relative paths to the freestanding core (single source of truth).
CORE_ROOT  := ../..
INC        := -I$(CORE_ROOT)/include

# Freestanding posture matches the host gate: no heap, no exceptions, no RTTI.
# -dkm selects the kernel-module object model.
CXXFLAGS   := -std=c++17 $(INC) -O2 -ffreestanding -fno-exceptions -fno-rtti \
              -Wall -Wextra -Werror -dkm

OBJS       := abcodec.o
OUT        := abcodec_dkm.out

all: $(OUT)

abcodec.o: $(CORE_ROOT)/src/abcodec.cpp
	$(CXX) $(CXXFLAGS) -c $< -o $@

# -r produces a partially-linked, downloadable kernel object for the target.
$(OUT): $(OBJS)
	$(CXX) -dkm -r $(OBJS) -o $@

clean:
	$(RM) $(OBJS) $(OUT)

.PHONY: all clean
