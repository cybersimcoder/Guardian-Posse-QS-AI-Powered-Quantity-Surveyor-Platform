# Minimal Zephyr application CMake file.
#
# find_package(Zephyr ...) is what makes this a Zephyr build: it pulls in the
# whole RTOS build system. ZEPHYR_BASE is set when you run `west zephyr-export`
# (or it's discovered automatically inside a west workspace).
cmake_minimum_required(VERSION 3.20.0)

find_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE})
project(zephyr_hello)

# Register our source file with the special Zephyr target named `app`.
target_sources(app PRIVATE src/main.c)
