/**
 * RTOS portability signal scanner — deterministic, dependency-free.
 *
 * Scans C / C++ / embedded source for patterns that are commonly problematic
 * when porting an SDK to a bare-metal or RTOS target (e.g. Zephyr, FreeRTOS,
 * Azure RTOS, NuttX). It is a SIGNAL scanner, NOT a proof of (in)compatibility:
 *
 *   - A flagged pattern is a *concern to review*, not a guarantee of failure —
 *     many flagged constructs are acceptable with the right RTOS abstraction.
 *   - A file with zero findings is NOT certified portable — the scan is a
 *     non-exhaustive heuristic and cannot see runtime behaviour, build flags,
 *     linker scripts, or on-target timing.
 *
 * The honest "next step" beyond this scan is the on-target validation ladder
 * (compile under the target toolchain → RTOS conformance suite → hardware
 * timing/footprint), which this tool does NOT perform.
 *
 * Comments and string literals are blanked before matching (line numbers are
 * preserved) so findings reflect actual code, not prose or string contents.
 */

export type RtosSeverity = "blocker" | "concern" | "note";

export interface RtosFinding {
  category: string;
  label: string;
  severity: RtosSeverity;
  file: string;
  line: number;
  snippet: string;
  why: string;
  fix: string;
}

export interface RtosScanFile {
  path: string;
  content: string;
}

export interface RtosScanResult {
  filesScanned: number;
  linesScanned: number;
  findings: RtosFinding[];
  byCategory: Record<string, number>;
  bySeverity: Record<RtosSeverity, number>;
  skippedFiles: string[];
  truncated: boolean;
}

interface Rule {
  category: string;
  label: string;
  severity: RtosSeverity;
  pattern: RegExp;
  why: string;
  fix: string;
  /** When true, report only the first match per file (avoids noise). */
  oncePerFile?: boolean;
}

const RULES: Rule[] = [
  {
    category: "dynamic-memory",
    label: "Dynamic heap allocation",
    severity: "concern",
    pattern: /\b(malloc|calloc|realloc|free)\s*\(/,
    why: "Heap allocation risks fragmentation and non-deterministic latency; many safety-critical RTOS configs forbid it after init.",
    fix: "Use static buffers, a fixed-block memory pool, or the RTOS's own allocator (e.g. k_mem_slab / pvPortMalloc) with bounded lifetime.",
  },
  {
    category: "dynamic-memory",
    label: "C++ new / delete",
    severity: "concern",
    pattern: /\b(new\s+[\w:<>]+|new\s*\[|delete\b|delete\s*\[\s*\])/,
    why: "operator new/delete pull in the heap and (often) exceptions, both commonly disabled on embedded targets.",
    fix: "Prefer stack/static objects, placement new into a pool, or container-free designs; verify against your target's freestanding limits.",
  },
  {
    category: "filesystem",
    label: "Filesystem / stdio file access",
    severity: "blocker",
    pattern: /\b(fopen|fread|fwrite|fclose|fseek|freopen)\s*\(|std::(i|o|f)stream\b/,
    why: "Bare-metal/RTOS targets usually have no hosted filesystem; these calls have no implementation without a porting layer.",
    fix: "Replace with an RTOS filesystem (LittleFS/FatFs) behind an abstraction, or remove file I/O from the portable core.",
  },
  {
    category: "blocking-io",
    label: "Console / stdio I/O",
    severity: "concern",
    pattern: /\b(printf|fprintf|scanf|sscanf|puts|gets|perror)\s*\(|std::(cout|cin|cerr|clog)\b/,
    why: "Standard I/O may block, is often unimplemented bare-metal, and can stall the scheduler.",
    fix: "Route diagnostics through the RTOS logging subsystem (e.g. LOG_INF / SEGGER RTT) and gate it out of the hot path.",
  },
  {
    category: "posix-threads",
    label: "POSIX / std threading primitive",
    severity: "blocker",
    pattern: /\bpthread_\w+\s*\(|std::(thread|mutex|condition_variable|async)\b/,
    why: "POSIX/std threading is a different concurrency model than RTOS tasks; it typically will not link or schedule correctly on-target.",
    fix: "Map to the RTOS's native primitives (k_thread / xTaskCreate, k_mutex / SemaphoreHandle_t) behind a thin portability shim.",
  },
  {
    category: "process-control",
    label: "Process / shell control",
    severity: "blocker",
    pattern: /\b(fork|vfork|execve|execl|execlp|execvp|system|waitpid|popen)\s*\(/,
    why: "There are no processes or a shell on an RTOS; these have no meaning on-target.",
    fix: "Remove entirely from the portable core — there is no RTOS equivalent.",
  },
  {
    category: "networking",
    label: "BSD socket call",
    severity: "concern",
    pattern: /\b(socket|connect|bind|listen|accept|recv|recvfrom|sendto|getaddrinfo)\s*\(/,
    why: "Raw BSD sockets assume a hosted network stack; RTOS networking (LwIP/Zephyr net) needs an abstraction and config.",
    fix: "Wrap network access behind an interface and bind it to the target's network stack; keep the core transport-agnostic.",
  },
  {
    category: "cpp-exceptions",
    label: "C++ exceptions",
    severity: "concern",
    pattern: /\b(throw|catch)\s*[\(;{]|\btry\s*\{/,
    why: "Exceptions are frequently compiled out (-fno-exceptions) on embedded targets due to code size and determinism.",
    fix: "Use explicit error-return/Result types; confirm whether the target build enables exceptions before relying on them.",
  },
  {
    category: "cpp-rtti",
    label: "C++ RTTI",
    severity: "concern",
    pattern: /\b(dynamic_cast|typeid)\b/,
    why: "RTTI is often disabled (-fno-rtti) on embedded targets; dynamic_cast/typeid then fail to compile.",
    fix: "Replace with static polymorphism, tagged unions, or virtual dispatch without RTTI.",
  },
  {
    category: "timing",
    label: "Host timing / sleep call",
    severity: "concern",
    pattern: /\b(usleep|nanosleep|gettimeofday|clock_gettime|Sleep)\s*\(/,
    why: "Host time/sleep APIs do not map to the RTOS tick/scheduler and can busy-wait or block tasks.",
    fix: "Use RTOS time primitives (k_sleep / vTaskDelay, k_uptime_get) so delays cooperate with the scheduler.",
  },
  {
    category: "non-reentrant",
    label: "Non-reentrant libc call",
    severity: "concern",
    pattern: /\b(strtok|rand|srand|asctime|ctime|gmtime|localtime|getenv|setlocale)\s*\(/,
    why: "These keep hidden static state and are unsafe under preemptive multitasking.",
    fix: "Use the _r reentrant variants or a thread/task-local equivalent guarded by the RTOS.",
  },
  {
    category: "heavy-stdlib",
    label: "Heap/exception-heavy STL header",
    severity: "note",
    pattern: /#\s*include\s*<(iostream|fstream|sstream|vector|string|map|unordered_map|set|list|deque|memory|functional|regex|thread|mutex|filesystem|chrono)>/,
    why: "Many STL containers allocate on the heap and assume exceptions/RTTI — implicitly pulling in the concerns above.",
    fix: "Prefer fixed-capacity containers (etl, static_vector) or plain arrays in the portable core; keep STL to the host side.",
    oncePerFile: true,
  },
  {
    category: "floating-point",
    label: "Floating-point usage",
    severity: "note",
    pattern: /\b(float|double)\b/,
    why: "On FPU-less MCUs floating point is emulated in software (large, slow); it can also break hard-real-time budgets.",
    fix: "Confirm the target has an FPU, or switch hot paths to fixed-point / integer math.",
    oncePerFile: true,
  },
];

const MAX_PER_CATEGORY_PER_FILE = 5;
const MAX_TOTAL_FINDINGS = 250;

/**
 * Blank out // line comments, block comments, and string/char literals while
 * preserving newlines (and therefore line numbers). Returns a string the same
 * length structure as the input for line-aligned matching.
 */
export function blankCommentsAndStrings(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  type Mode = "code" | "line" | "block" | "string" | "char";
  let mode: Mode = "code";

  while (i < n) {
    const c = src[i];
    const next = i + 1 < n ? src[i + 1] : "";

    if (mode === "code") {
      if (c === "/" && next === "/") {
        mode = "line";
        out += "  ";
        i += 2;
      } else if (c === "/" && next === "*") {
        mode = "block";
        out += "  ";
        i += 2;
      } else if (c === '"') {
        mode = "string";
        out += " ";
        i += 1;
      } else if (c === "'") {
        mode = "char";
        out += " ";
        i += 1;
      } else {
        out += c;
        i += 1;
      }
    } else if (mode === "line") {
      if (c === "\n") {
        mode = "code";
        out += "\n";
      } else {
        out += " ";
      }
      i += 1;
    } else if (mode === "block") {
      if (c === "*" && next === "/") {
        mode = "code";
        out += "  ";
        i += 2;
      } else {
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
    } else if (mode === "string") {
      if (c === "\\") {
        out += "  ";
        i += 2;
      } else if (c === '"') {
        mode = "code";
        out += " ";
        i += 1;
      } else {
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
    } else {
      // char literal
      if (c === "\\") {
        out += "  ";
        i += 2;
      } else if (c === "'") {
        mode = "code";
        out += " ";
        i += 1;
      } else {
        out += c === "\n" ? "\n" : " ";
        i += 1;
      }
    }
  }
  return out;
}

function emptySeverity(): Record<RtosSeverity, number> {
  return { blocker: 0, concern: 0, note: 0 };
}

/**
 * Run the deterministic scan over a set of files. Pure function — same input
 * always yields the same output.
 */
export function scanRtosPortability(files: RtosScanFile[]): RtosScanResult {
  const findings: RtosFinding[] = [];
  const byCategory: Record<string, number> = {};
  const bySeverity = emptySeverity();
  const skippedFiles: string[] = [];
  let filesScanned = 0;
  let linesScanned = 0;
  let truncated = false;

  for (const f of files) {
    if (typeof f?.content !== "string" || typeof f?.path !== "string") {
      skippedFiles.push(String(f?.path ?? "(unnamed)"));
      continue;
    }
    filesScanned += 1;
    const rawLines = f.content.split(/\r?\n/);
    const codeLines = blankCommentsAndStrings(f.content).split(/\r?\n/);
    linesScanned += codeLines.length;

    const perCategoryCount: Record<string, number> = {};
    const firedOnceFile = new Set<string>();

    for (let li = 0; li < codeLines.length; li++) {
      if (findings.length >= MAX_TOTAL_FINDINGS) {
        truncated = true;
        break;
      }
      const code = codeLines[li];
      if (!code.trim()) continue;

      for (const rule of RULES) {
        if (rule.oncePerFile && firedOnceFile.has(rule.category)) continue;
        if (!rule.pattern.test(code)) continue;

        const catKey = `${f.path}::${rule.category}`;
        const count = perCategoryCount[catKey] ?? 0;
        if (!rule.oncePerFile && count >= MAX_PER_CATEGORY_PER_FILE) {
          truncated = true;
          continue;
        }
        perCategoryCount[catKey] = count + 1;
        if (rule.oncePerFile) firedOnceFile.add(rule.category);

        const snippet = (rawLines[li] ?? "").trim().slice(0, 200);
        findings.push({
          category: rule.category,
          label: rule.label,
          severity: rule.severity,
          file: f.path,
          line: li + 1,
          snippet,
          why: rule.why,
          fix: rule.fix,
        });
        byCategory[rule.category] = (byCategory[rule.category] ?? 0) + 1;
        bySeverity[rule.severity] += 1;
      }
    }
    if (findings.length >= MAX_TOTAL_FINDINGS) truncated = true;
  }

  return {
    filesScanned,
    linesScanned,
    findings,
    byCategory,
    bySeverity,
    skippedFiles,
    truncated,
  };
}
