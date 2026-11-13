"""Non-executing lexical import candidates, never a JS parser or closure verdict."""
from collections import Counter, deque
import posixpath
import re

MAX_FILE = 32 * 1024**2
PREFIX = "artifacts/api-server/dist/"
ENTRYPOINTS = (PREFIX + "index.mjs", PREFIX + "aiEscapeSimulationWorker.mjs")
SAFE_SPECIFIER = re.compile(r"[A-Za-z0-9_@./:+-]{1,300}")
PACKAGE = re.compile(r"(?:@[A-Za-z0-9_-][A-Za-z0-9_.-]*/)?[A-Za-z0-9_-][A-Za-z0-9_.-]*")
IDENTIFIER = re.compile(r"[A-Za-z_$][A-Za-z0-9_$]*")
BARE_BUILTINS = set(("assert async_hooks buffer child_process cluster console constants crypto "
                     "dgram diagnostics_channel dns domain events fs http http2 https inspector "
                     "module net os path perf_hooks process punycode querystring readline repl "
                     "stream string_decoder sys timers tls trace_events tty url util v8 vm wasi "
                     "worker_threads zlib").split())


def tokens(text, gaps):
    """Small conservative lexer. Opaque/ambiguous constructs are counted, not proved."""
    i, previous = 0, ""
    while i < len(text):
        c = text[i]
        if c.isspace():
            i += 1
            continue
        if text.startswith("//", i) or (i == 0 and text.startswith("#!", i)):
            end = text.find("\n", i)
            i = len(text) if end < 0 else end + 1
            continue
        if text.startswith("/*", i):
            end = text.find("*/", i + 2)
            if end < 0:
                gaps["unterminatedComments"] += 1
                return
            i = end + 2
            continue
        if c in "'\"`":
            quote, start = c, i + 1
            i += 1
            escaped = False
            while i < len(text) and text[i] != quote:
                if text[i] == "\\":
                    escaped = True
                    i += 2
                else:
                    i += 1
            if i >= len(text):
                gaps["unterminatedLiterals"] += 1
                return
            raw = text[start:i] if i - start <= 512 else None
            i += 1
            if quote == "`":
                gaps["opaqueTemplates"] += 1
                kind, value = "opaque", ""
            else:
                kind, value = "string", None if escaped else raw
            yield kind, value
            previous = "literal"
            continue
        if c == "/":
            # Regex-vs-division is grammar dependent. The heuristic is explicitly
            # surfaced and never used to declare a complete import graph.
            gaps["slashHeuristicSites"] += 1
            if previous in ("", "=", "(", "[", "{", ",", ":", ";", "!", "?", "return", "=>"):
                j, bracket, closed = i + 1, False, False
                while j < len(text) and text[j] not in "\r\n":
                    if text[j] == "\\":
                        j += 2
                        continue
                    if text[j] == "[":
                        bracket = True
                    elif text[j] == "]":
                        bracket = False
                    elif text[j] == "/" and not bracket:
                        closed = True
                        j += 1
                        while j < len(text) and text[j].isalpha():
                            j += 1
                        break
                    j += 1
                if closed:
                    i = j
                    previous = "literal"
                    yield "opaque", ""
                    continue
            i += 1
            previous = "/"
            yield "punct", "/"
            continue
        match = IDENTIFIER.match(text, i)
        if match:
            value = match[0]
            i += len(value)
            previous = value
            yield "identifier", value
            continue
        value = "=>" if text.startswith("=>", i) else c
        i += len(value)
        previous = value
        yield "punct", value


class Lookahead:
    def __init__(self, iterable):
        self.iterator, self.cache = iter(iterable), deque()

    def peek(self, offset=0):
        while len(self.cache) <= offset:
            value = next(self.iterator, None)
            if value is None:
                return None
            self.cache.append(value)
        return self.cache[offset]

    def pop(self):
        return self.cache.popleft() if self.cache else next(self.iterator, None)


def literal_candidates(text):
    gaps, observations = Counter(), set()
    stream = Lookahead(tokens(text, gaps))
    previous = None
    while True:
        token = stream.pop()
        if token is None:
            break
        kind, value = token
        if kind == "identifier" and previous not in (("punct", "."),):
            if value in ("import", "require") or re.fullmatch(r"__require\d*", value):
                next_token = stream.peek()
                if next_token == ("punct", "("):
                    literal, end = stream.peek(1), stream.peek(2)
                    dynamic = value == "import"
                    if (literal and literal[0] == "string" and literal[1] is not None and
                            end in (("punct", ")"), ("punct", ",") if dynamic else ("punct", ")"))):
                        observations.add(("dynamic-import" if dynamic else "require-candidate", literal[1]))
                    else:
                        gaps["nonliteralOrUnsupportedLoaderCalls"] += 1
                elif value == "import" and next_token and next_token[0] == "string":
                    if next_token[1] is None:
                        gaps["escapedOrOversizedImportStrings"] += 1
                    else:
                        observations.add(("import-statement", next_token[1]))
                elif value == "import" and next_token != ("punct", "."):
                    find_from(stream, observations, gaps, "import-statement")
            elif value == "export" and stream.peek() in (("punct", "{"), ("punct", "*")):
                find_from(stream, observations, gaps, "export-from")
        previous = token
    return observations, dict(gaps)


def find_from(stream, observations, gaps, kind):
    for offset in range(512):
        token = stream.peek(offset)
        if token is None or token == ("punct", ";"):
            return
        if token == ("identifier", "from"):
            literal = stream.peek(offset + 1)
            if literal and literal[0] == "string" and literal[1] is not None:
                observations.add((kind, literal[1]))
            else:
                gaps["unsupportedFromClauses"] += 1
            return
    gaps["fromClauseLookaheadLimit"] += 1


def classify(specifier, importer, inventory_paths):
    if not SAFE_SPECIFIER.fullmatch(specifier):
        return "withheld", None
    if specifier.startswith("node:"):
        return "builtin-candidate", specifier
    if specifier.startswith(("./", "../")):
        target = posixpath.normpath(posixpath.join(posixpath.dirname(importer), specifier))
        if not target.startswith(PREFIX):
            return "relative-outside-api-output-not-read", None
        return ("relative-in-inventory" if target in inventory_paths else
                "relative-not-in-inventory"), target
    if specifier.startswith(("/", "#")) or ":" in specifier:
        return "withheld", None
    parts = specifier.split("/")
    root = "/".join(parts[:2]) if specifier.startswith("@") else parts[0]
    if not PACKAGE.fullmatch(root) or any(part in (".", "..", "") for part in parts):
        return "withheld", None
    if parts[0] in BARE_BUILTINS:
        return "builtin-candidate", specifier
    return "external-package-candidate", root
