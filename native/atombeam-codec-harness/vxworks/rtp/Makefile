# VxWorks RTP (Real-Time Process) build profile — TEMPLATE ONLY.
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
#   make            # produces abcodec_rtp.vxe (a downloadable RTP executable)
#
# Honesty: an unconfigured WIND_BASE fails loudly — a missing toolchain must
# never look like a successful build.

WIND_BASE        ?=
WIND_CC_SYSROOT  ?=

ifeq ($(strip $(WIND_BASE)),)
$(error WIND_BASE is not set. This template needs a licensed Wind River install; \
        it is not buildable in this repository.)
endif

CXX        := wr-cc
CORE_ROOT  := ../..
INC        := -I$(CORE_ROOT)/include -Iinclude

# The codec core stays freestanding even inside an RTP: it allocates nothing and
# calls no OS service. -rtp selects the user-space process object model.
CXXFLAGS   := -std=c++17 $(INC) -O2 -ffreestanding -fno-exceptions -fno-rtti \
              -Wall -Wextra -Werror -rtp

OBJS       := abcodec.o
OUT        := abcodec_rtp.vxe

all: $(OUT)

abcodec.o: $(CORE_ROOT)/src/abcodec.cpp
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(OUT): $(OBJS)
	$(CXX) -rtp $(OBJS) -o $@

clean:
	$(RM) $(OBJS) $(OUT)

.PHONY: all clean
