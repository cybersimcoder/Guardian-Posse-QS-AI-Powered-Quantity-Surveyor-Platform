/**
 * RTOS target detection — deterministic, dependency-free.
 *
 * Scans uploaded source/header/build files to identify:
 *  - Which RTOS the SDK is written for or targeting
 *  - Target MCU / architecture family
 *  - Port configuration files present
 *  - An honest portability complexity estimate
 *
 * HONESTY CONTRACT:
 *  - Detection is pattern-based signal only — a match is a HINT, not a proof.
 *  - Absence of a match does NOT mean "no RTOS dependency" — custom HALs and
 *    build-flag-driven macros are invisible to a source scan.
 *  - Complexity is a rough estimate, never a certification level.
 */

export interface RtosProfile {
  /** RTOS IDs detected (may be more than one if SDK supports multiple targets). */
  detected: string[];
  /** Human-readable names for detected RTOSes. */
  detectedNames: string[];
  /** The single most likely RTOS, or null if none found. */
  primaryRtos: string | null;
  /** The primary RTOS's formal name. */
  primaryRtosName: string | null;
  /** MCU / architecture family hints. */
  targetHints: string[];
  /** Port-configuration file names found in the uploaded set. */
  configFiles: string[];
  /**
   * Rough portability effort estimate:
   *   low    — SDK has explicit RTOS abstraction layer, few host-OS ties
   *   medium — some RTOS API calls present, partial abstraction
   *   high   — heavy host-OS dependencies, significant porting work expected
   *   unknown — not enough signal to estimate
   */
  portingComplexity: "low" | "medium" | "high" | "unknown";
  /** Honest, plain-language notes about what was detected and what it means. */
  notes: string[];
}

interface RtosPattern {
  id: string;
  name: string;
  /** Patterns matched against blanked source (comments/strings stripped). */
  patterns: RegExp[];
  /** How many pattern matches are needed before we consider it detected. */
  threshold: number;
}

interface McuPattern {
  id: string;
  name: string;
  patterns: RegExp[];
}

interface ConfigFilePattern {
  pattern: RegExp;
  label: string;
}

const RTOS_PATTERNS: RtosPattern[] = [
  {
    id: "freertos",
    name: "FreeRTOS",
    threshold: 2,
    patterns: [
      /\bFreeRTOS\.h\b/,
      /\btask\.h\b/,
      /\bxTaskCreate\s*\(/,
      /\bvTaskDelay\s*\(/,
      /\bFreeRTOSConfig\.h\b/,
      /\bportDISABLE_INTERRUPTS\b/,
      /\bconfigTICK_RATE_HZ\b/,
      /\bxQueueCreate\s*\(/,
      /\bxSemaphoreCreate\b/,
      /\bvPortFree\s*\(/,
      /\bpvPortMalloc\s*\(/,
      /\bTaskHandle_t\b/,
      /\bQueueHandle_t\b/,
      /\bSemaphoreHandle_t\b/,
    ],
  },
  {
    id: "zephyr",
    name: "Zephyr RTOS",
    threshold: 2,
    patterns: [
      /zephyr\/kernel\.h/,
      /\bk_thread_create\s*\(/,
      /\bK_THREAD_DEFINE\b/,
      /\bk_sleep\s*\(/,
      /zephyr\/device\.h/,
      /\bk_mutex_lock\s*\(/,
      /\bk_sem_take\s*\(/,
      /\bCONFIG_[A-Z_]{3,}\b/,
      /\bk_msleep\s*\(/,
      /\bK_MSEC\s*\(/,
    ],
  },
  {
    id: "azure-rtos",
    name: "Azure RTOS / ThreadX",
    threshold: 2,
    patterns: [
      /\btx_api\.h\b/,
      /\btx_thread_create\s*\(/,
      /\bTX_THREAD\b/,
      /\btx_mutex_get\s*\(/,
      /\btx_queue_send\s*\(/,
      /\bTX_TIMER\b/,
      /\btx_byte_allocate\s*\(/,
      /\btx_block_allocate\s*\(/,
    ],
  },
  {
    id: "nuttx",
    name: "NuttX",
    threshold: 2,
    patterns: [
      /nuttx\/config\.h/,
      /nuttx\/arch\.h/,
      /\bnxsched_\w+\s*\(/,
      /\bCONFIG_NUTTX\b/,
      /nuttx\/irq\.h/,
      /\btask_create\s*\(.*CONFIG/,
    ],
  },
  {
    id: "vxworks",
    name: "VxWorks",
    threshold: 2,
    patterns: [
      /\bvxWorks\.h\b/,
      /\btaskSpawn\s*\(/,
      /\bsemBCreate\s*\(/,
      /\bmsgQCreate\s*\(/,
      /\bwdCreate\s*\(/,
      /\bintConnect\s*\(/,
    ],
  },
  {
    id: "safertos",
    name: "SafeRTOS",
    threshold: 1,
    patterns: [
      /SafeRTOS_API\.h/,
      /\bxSafeRTOSCreate\b/,
      /\bvSafeRTOS\w+\s*\(/,
    ],
  },
  {
    id: "rtems",
    name: "RTEMS",
    threshold: 2,
    patterns: [
      /\brtems\.h\b/,
      /\brtems_task_create\s*\(/,
      /\bRTEMS_[A-Z_]+\b/,
      /\brtems_semaphore_create\s*\(/,
    ],
  },
  {
    id: "embos",
    name: "embOS (SEGGER)",
    threshold: 2,
    patterns: [
      /\bRTOS\.h\b/,
      /\bOS_TASK_Create\s*\(/,
      /\bOS_MUTEX_\w+\s*\(/,
      /\bOS_QUEUE_\w+\s*\(/,
      /\bOS_TIME_\w+\s*\(/,
    ],
  },
  {
    id: "qnx",
    name: "QNX Neutrino",
    threshold: 2,
    patterns: [
      /sys\/neutrino\.h/,
      /\bMsgSend\s*\(/,
      /\bMsgReceive\s*\(/,
      /\bChannelCreate\s*\(/,
      /\bConnectAttach\s*\(/,
    ],
  },
];

const MCU_PATTERNS: McuPattern[] = [
  {
    id: "stm32",
    name: "STM32 (ARM Cortex-M)",
    patterns: [/\bstm32[fhlmuwg]\d/i, /\bHAL_\w+\s*\(/, /\b__STM32\w*\b/],
  },
  {
    id: "esp32",
    name: "ESP32 (Xtensa / RISC-V)",
    patterns: [/esp_idf/, /\besp32\b/i, /\bESP_LOG\w*\s*\(/, /\besp_err_t\b/, /\besp_wifi\b/],
  },
  {
    id: "nrf5x",
    name: "Nordic nRF5x (ARM Cortex-M)",
    patterns: [/\bnrf_\w+\s*\(/, /\bNRF_[A-Z]+\b/, /\bnrfx_\w+\s*\(/, /\bsdk_config\.h\b/],
  },
  {
    id: "cortex-m",
    name: "ARM Cortex-M (generic)",
    patterns: [/\bNVIC_\w+\s*\(/, /\bSysTick_Config\s*\(/, /\b__CM[0-9]+_REV\b/, /\bCMSIS\b/],
  },
  {
    id: "cortex-r",
    name: "ARM Cortex-R (hard real-time)",
    patterns: [/\b__CORTEX_R\b/, /\bCortex-R[45]\b/i],
  },
  {
    id: "riscv",
    name: "RISC-V",
    patterns: [/riscv\/csr\.h/, /\b__riscv\b/, /\bMSTATUS\b/, /\bCSR_\w+\b/],
  },
  {
    id: "msp430",
    name: "TI MSP430",
    patterns: [/\bmsp430\.h\b/, /\bMSP430[A-Z0-9]+\b/, /\b__MSP430\w*\b/],
  },
  {
    id: "pic32",
    name: "Microchip PIC32 / SAM",
    patterns: [/\bp32mx\d/i, /\bsam[a-z]\d/i, /\b__PIC32\b/],
  },
];

const CONFIG_FILE_PATTERNS: ConfigFilePattern[] = [
  { pattern: /FreeRTOSConfig\.h$/i, label: "FreeRTOS port configuration (FreeRTOSConfig.h)" },
  { pattern: /portmacro\.h$/i, label: "FreeRTOS port macro header (portmacro.h)" },
  { pattern: /port\.c$/i, label: "RTOS port implementation (port.c)" },
  { pattern: /tx_user\.h$/i, label: "Azure RTOS user config (tx_user.h)" },
  { pattern: /prj\.conf$/i, label: "Zephyr project Kconfig (prj.conf)" },
  { pattern: /defconfig$/i, label: "Zephyr board defconfig" },
  { pattern: /\.ld$/i, label: "Linker script" },
  { pattern: /scatter\.sct$/i, label: "ARM scatter file (Keil MDK)" },
  { pattern: /memory\.x$/i, label: "Memory layout file (memory.x)" },
  { pattern: /startup_\w+\.s$/i, label: "Startup assembly file" },
  { pattern: /system_stm32\w+\.c$/i, label: "STM32 system clock config" },
  { pattern: /CMSIS\//i, label: "CMSIS hardware abstraction layer" },
  { pattern: /sdk_config\.h$/i, label: "Nordic nRF5 SDK configuration" },
  { pattern: /app_config\.h$/i, label: "Application configuration header" },
  { pattern: /Kconfig$/i, label: "Kconfig build configuration" },
];

export function detectRtosProfile(files: { path: string; content: string }[]): RtosProfile {
  const detectedRtos: Map<string, { name: string; hits: number }> = new Map();
  const detectedMcu: Set<string> = new Set();
  const configFiles: string[] = [];

  for (const file of files) {
    const src = file.content;
    const pathLower = file.path.toLowerCase();

    // Config file detection (by path name)
    for (const cp of CONFIG_FILE_PATTERNS) {
      if (cp.pattern.test(file.path) || cp.pattern.test(pathLower)) {
        const label = `${cp.label} — ${file.path}`;
        if (!configFiles.includes(label)) configFiles.push(label);
      }
    }

    // RTOS detection
    for (const rp of RTOS_PATTERNS) {
      let hits = 0;
      for (const pat of rp.patterns) {
        if (pat.test(src)) hits++;
      }
      if (hits > 0) {
        const existing = detectedRtos.get(rp.id);
        detectedRtos.set(rp.id, {
          name: rp.name,
          hits: (existing?.hits ?? 0) + hits,
        });
      }
    }

    // MCU detection
    for (const mp of MCU_PATTERNS) {
      for (const pat of mp.patterns) {
        if (pat.test(src)) {
          detectedMcu.add(mp.name);
          break;
        }
      }
    }
  }

  // Filter to RTOSes that meet their detection threshold
  const qualified: { id: string; name: string; hits: number }[] = [];
  for (const [id, { name, hits }] of detectedRtos) {
    const rp = RTOS_PATTERNS.find((r) => r.id === id);
    if (rp && hits >= rp.threshold) {
      qualified.push({ id, name, hits });
    }
  }
  qualified.sort((a, b) => b.hits - a.hits);

  const detected = qualified.map((q) => q.id);
  const detectedNames = qualified.map((q) => q.name);
  const primaryRtos = qualified[0]?.id ?? null;
  const primaryRtosName = qualified[0]?.name ?? null;
  const targetHints = Array.from(detectedMcu);

  // Portability complexity estimate
  const portingComplexity = estimateComplexity(qualified.length, configFiles.length, targetHints.length, files.length);

  const notes = buildNotes(qualified, targetHints, configFiles, files.length);

  return {
    detected,
    detectedNames,
    primaryRtos,
    primaryRtosName,
    targetHints,
    configFiles,
    portingComplexity,
    notes,
  };
}

function estimateComplexity(
  rtosCount: number,
  configCount: number,
  mcuCount: number,
  fileCount: number,
): "low" | "medium" | "high" | "unknown" {
  if (fileCount < 3) return "unknown";
  if (rtosCount === 0 && configCount === 0 && mcuCount === 0) return "unknown";

  // Already has RTOS-specific config → lower porting friction to that RTOS
  if (rtosCount >= 1 && configCount >= 2) return "low";
  if (rtosCount >= 1 && configCount >= 1) return "medium";
  if (rtosCount === 0 && configCount === 0) return "high";
  return "medium";
}

function buildNotes(
  qualified: { id: string; name: string; hits: number }[],
  targetHints: string[],
  configFiles: string[],
  fileCount: number,
): string[] {
  const notes: string[] = [];

  if (fileCount < 3) {
    notes.push("Very few files were uploaded — detection signal is weak. Upload the full SDK source tree for a more complete profile.");
  }

  if (qualified.length === 0) {
    notes.push(
      "No RTOS-specific API patterns were detected. The SDK may be bare-metal, OS-agnostic, or use a custom HAL that hides the RTOS dependency. " +
      "This is a SIGNAL scan — absence of detection is not confirmation of portability.",
    );
  } else if (qualified.length === 1) {
    notes.push(
      `Detected patterns consistent with ${qualified[0].name}. The SDK appears to be written for or already partially ported to this RTOS. ` +
      "Review the configuration files to confirm the port is complete.",
    );
  } else {
    notes.push(
      `Multiple RTOS patterns detected (${qualified.map((q) => q.name).join(", ")}). ` +
      "This may indicate a multi-RTOS abstraction layer, a partially migrated codebase, or bundled third-party dependencies.",
    );
  }

  if (targetHints.length > 0) {
    notes.push(
      `MCU / architecture hints found: ${targetHints.join(", ")}. ` +
      "Verify that the target build chain and HAL match these families before attempting a port.",
    );
  }

  if (configFiles.length > 0) {
    notes.push(
      `Port-configuration files detected: ${configFiles.length} file(s) found. ` +
      "Review each config file to confirm tick rates, stack sizes, heap policy, and interrupt priorities match your target hardware.",
    );
  }

  if (qualified.some((q) => q.id === "freertos")) {
    notes.push(
      "FreeRTOS detected. Key upgrade path to CMMC/safety grades: SafeRTOS (formal verification, IEC 61508 SIL 3 / IEC 62443 L3 certified) " +
      "is a direct source-compatible superset. Evaluate whether your target market requires a certified RTOS kernel.",
    );
  }
  if (qualified.some((q) => q.id === "zephyr")) {
    notes.push(
      "Zephyr RTOS detected. Zephyr has built-in CMSIS-RTOS2, Bluetooth, and networking — confirm CONFIG_* guards " +
      "disable unused subsystems to minimize attack surface for CMMC SC / CM controls.",
    );
  }

  return notes;
}
