import { describe, expect, it } from "vitest";
import { isNativeNucleusDestination } from "./nativeNucleusDestination.js";

describe("native Nucleus field destination configuration", () => {
  it.each(["http://localhost:7340", "http://127.0.0.1:7341/", "https://[::1]:7340"])
    ("accepts only explicit loopback base %s", url => expect(isNativeNucleusDestination(url)).toBe(true));
  it.each(["https://remote.example.test", "http://192.168.1.8:7340", "file:///tmp/codec",
    "http://localhost.evil.test:7340", "http://fixture:secret@127.0.0.1:7340",
    "http://127.0.0.1:7340/path", "http://localhost:7340/?redirect=remote",
    "http://localhost:7340/#fragment", "not a URL"])
    ("rejects unsupported destination %s", url => expect(isNativeNucleusDestination(url)).toBe(false));
});
