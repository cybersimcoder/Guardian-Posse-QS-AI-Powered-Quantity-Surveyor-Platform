#!/usr/bin/env python3
"""Signed gateway template for the existing private pilot, not an installer.

The admitted controller must substitute the manifest placeholder, verify these
derived bytes, and preserve the existing loopback listener and runtime controls.
"""
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import urllib.parse

MANIFEST = "__ADMITTED_RELEASE_MANIFEST_SHA256__"
APPROVED_BROWSER_ORIGIN = "https://8080-cs-909785144938-default.cs-us-central1-pits.cloudshell.dev"
HOP = {"connection", "transfer-encoding", "keep-alive", "proxy-authenticate",
       "proxy-authorization", "te", "trailer", "upgrade"}
APP_AUTH_HEADER = "X-GP-Application-Authorization"
# This source is part of the signed gateway template, not a mutable remote asset.
# Install before application modules on every served HTML entrypoint.
BROWSER_TRANSPORT = r"""
(() => {
  "use strict";
  const approved = "__GP_APPROVED_BROWSER_ORIGIN__";
  if (location.origin !== approved) return;
  const originalFetch = window.fetch.bind(window);
  const header = "X-GP-Application-Authorization";
  window.fetch = function(input, init) {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const api = url.origin === approved &&
      (url.pathname === "/api" || url.pathname.startsWith("/api/") ||
       url.pathname.startsWith("/api-server/api/"));
    if (!api) return originalFetch(input, init);
    if (request.headers.has(header)) {
      return Promise.reject(new TypeError("Ambiguous application authorization"));
    }
    const authorization = request.headers.get("Authorization");
    if (!authorization) return originalFetch(input, init);
    if (!/^Bearer [A-Za-z0-9._~-]+$/.test(authorization) ||
        request.mode === "no-cors") {
      return Promise.reject(new TypeError("Unsupported application authorization"));
    }
    const headers = new Headers(request.headers);
    headers.delete("Authorization");
    headers.set(header, authorization);
    return originalFetch(new Request(request, {
      headers, credentials: "same-origin", redirect: "error"
    }));
  };
})();
"""


def browser_html(raw):
    marker = b"<head>"
    if raw.count(marker) != 1:
        raise ValueError("expected one HTML head for private transport")
    source = BROWSER_TRANSPORT.replace(
        "__GP_APPROVED_BROWSER_ORIGIN__", APPROVED_BROWSER_ORIGIN)
    script = b"<script>" + source.encode("utf-8") + b"</script>"
    return raw.replace(marker, marker + script, 1)


def api_headers(headers):
    """Normalize only this admitted preview origin; never trust arbitrary hosts.

    Cloud Shell cookies authenticate its proxy, not the VM API. Do not forward
    them. App identity remains the unchanged API's platform bearer verification.
    """
    origins = headers.get_all("Origin") or []
    if len(origins) > 1:
        raise ValueError("duplicate origin")
    authorizations = headers.get_all("Authorization") or []
    application_authorizations = headers.get_all(APP_AUTH_HEADER) or []
    if len(authorizations) > 1 or len(application_authorizations) > 1:
        raise ValueError("duplicate authorization")
    if any(len(headers.get_all(name) or []) > 1
           for name in ("Sec-Fetch-Site", "Referer")):
        raise ValueError("duplicate browser context")
    external_origin = origins[0] if origins else None
    normalized = external_origin == APPROVED_BROWSER_ORIGIN
    if normalized and headers.get("Sec-Fetch-Site") not in (None, "same-origin"):
        raise ValueError("inconsistent fetch origin")
    application_authorization = None
    if application_authorizations:
        referer = urllib.parse.urlsplit(headers.get("Referer", ""))
        referer_origin = referer.scheme + "://" + referer.netloc
        if (authorizations or headers.get("Sec-Fetch-Site") != "same-origin"
                or external_origin not in (None, APPROVED_BROWSER_ORIGIN)
                or not (normalized or referer_origin == APPROVED_BROWSER_ORIGIN)):
            raise ValueError("unapproved application authorization transport")
        application_authorization = application_authorizations[0]
        if not re.fullmatch(r"Bearer [A-Za-z0-9._~-]{1,16384}", application_authorization):
            raise ValueError("invalid application authorization transport")
    outgoing = {
        key: value for key, value in headers.items()
        if key.lower() not in HOP | {
            "host", "accept-encoding", "content-length", "cookie",
            APP_AUTH_HEADER.lower(),
        } and not (normalized and key.lower() == "origin")
    }
    if application_authorization:
        # This restores transport only. The unchanged API must verify the JWT.
        outgoing["Authorization"] = application_authorization
    outgoing["Host"] = "127.0.0.1:3100"
    # Unrecognized Origin is intentionally retained for the frozen API to deny.
    return outgoing


class Handler(BaseHTTPRequestHandler):
    server_version = "GPPrivatePilot/2"
    protocol_version = "HTTP/1.0"
    manifest = None
    components = ()

    def log_message(self, *args):
        pass

    def dispatch(self):
        try:
            if self.path == "/__gp_health" and self.command in ("GET", "HEAD"):
                raw = json.dumps({
                    "status": "private-web-ready", "manifestSha256": self.manifest,
                }).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(raw)
                return
            parsed = urllib.parse.urlsplit(self.path)
            if parsed.scheme or parsed.netloc:
                self.send_error(400)
                return
            if parsed.path == "/api" or parsed.path.startswith(("/api/", "/api-server/api/")):
                if self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length") or []) > 1:
                    self.send_error(411)
                    return
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 <= length <= 16 * 1024 * 1024:
                    self.send_error(413)
                    return
                headers = api_headers(self.headers)
                body = self.rfile.read(length) if length else None
                connection = http.client.HTTPConnection("127.0.0.1", 3100, timeout=45)
                try:
                    connection.request(self.command, self.path, body=body, headers=headers)
                    reply = connection.getresponse()
                    self.send_response(reply.status)
                    for key, value in reply.getheaders():
                        if key.lower() not in HOP | {"set-cookie"}:
                            self.send_header(key, value)
                    self.send_header("Connection", "close")
                    self.end_headers()
                    if self.command != "HEAD":
                        while True:
                            chunk = reply.read1(65536)
                            if not chunk:
                                break
                            self.wfile.write(chunk)
                            self.wfile.flush()
                finally:
                    connection.close()
                return
            if self.command not in ("GET", "HEAD"):
                self.send_error(405)
                return
            name = urllib.parse.unquote(parsed.path, errors="strict")
            if "\\" in name or "\x00" in name or any(part in (".", "..") for part in name.split("/")):
                self.send_error(400)
                return
            match = next(((base, root) for base, root in self.components
                          if base == "/" or name == base or name.startswith(base + "/")), None)
            if match is None:
                self.send_error(404)
                return
            base, root = match
            relative = name.lstrip("/") if base == "/" else name[len(base):].lstrip("/")
            candidate = root / (relative or "index.html")
            if candidate.is_dir():
                candidate /= "index.html"
            if not candidate.is_file() and "." not in Path(relative).name:
                candidate = root / "index.html"
            candidate = candidate.resolve(strict=True)
            if not candidate.is_relative_to(root.resolve()) or not candidate.is_file():
                self.send_error(404)
                return
            html = browser_html(candidate.read_bytes()) if candidate.suffix == ".html" else None
            self.send_response(200)
            self.send_header("Content-Type", mimetypes.guess_type(candidate.name)[0] or "application/octet-stream")
            self.send_header("Content-Length", str(len(html) if html is not None else candidate.stat().st_size))
            self.send_header("Cache-Control", "no-store" if candidate.suffix == ".html" else "private, max-age=3600")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            if self.command != "HEAD":
                if html is not None:
                    self.wfile.write(html)
                else:
                    with candidate.open("rb") as source:
                        while chunk := source.read(65536):
                            self.wfile.write(chunk)
        except (FileNotFoundError, ValueError):
            self.send_error(400)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (OSError, http.client.HTTPException):
            self.send_error(502)
        finally:
            self.close_connection = True

    do_GET = do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = dispatch


def main():
    if not re.fullmatch(r"[a-f0-9]{64}", MANIFEST):
        raise SystemExit("Gateway template has not been admitted to a signed release.")
    runtime = Path("/srv/guardian-posse/cloud-runtimes") / MANIFEST
    raw = (Path("/srv/guardian-posse/cloud-releases") / MANIFEST / "release-manifest.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != MANIFEST:
        raise SystemExit("SIGNED_WEB_MANIFEST_CHANGED")
    Handler.manifest = MANIFEST
    Handler.components = sorted([
        ((component["basePath"].rstrip("/") or "/"), runtime / component["directory"].split("/")[-1])
        for component in json.loads(raw)["components"] if component["kind"] == "web"
    ], key=lambda entry: len(entry[0]), reverse=True)
    ThreadingHTTPServer(("127.0.0.1", 8080), Handler).serve_forever()


if __name__ == "__main__":
    main()
