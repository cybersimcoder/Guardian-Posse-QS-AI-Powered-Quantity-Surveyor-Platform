#!/usr/bin/env python3
"""Install a per-user desktop shortcut; never start or configure a service."""

import argparse
import fcntl
import hashlib
import ipaddress
import json
import os
import pwd
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from contextlib import redirect_stdout
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


NAME = "guardian-posse-pi-launcher"
SCRIPT = Path(__file__).resolve()
ICON = NAME + ".svg"
MANAGED = {"launcher.py", "target-url", ICON}
LOCAL_NETS = tuple(map(ipaddress.ip_network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7")))
LABELS = {
    "pi1": "Guardian Posse · Pi 1 Sovereign",
    "pi2": "Guardian Posse · Pi 2 Pen Testing",
    "generic": "Guardian Posse Pi",
}
# Exact maintained predecessor, not permission to replace customized launchers.
PREVIOUS_LAUNCHERS = {
    "0e19eb5dc109098275873cb90dcbc831696a5aa232fb63ad91322c1e9c8040c4",
    "9af1edc54d78db191f8e3028ff621282a8d9ff11a3290c40f161b34620a5b99a",
}
OUTCOMES = {"created", "already_present", "skipped_headless", "skipped_agent_only",
            "blocked_conflict", "failed"}


class ShortcutConflict(ValueError):
    """Existing operator files or configuration must not be replaced."""


def report_outcome(status, role, evidence_dir=None, status_only=False):
    """New, unsigned per-attempt evidence; never edit an installation receipt."""
    if status not in OUTCOMES:
        raise ValueError("Unknown desktop shortcut outcome.")
    record = {
        "schema": "gp.pi-desktop-shortcut.v1",
        "observedAt": datetime.now(timezone.utc).isoformat(),
        "role": role,
        "outcome": status,
        "scope": "shortcut-files-only",
        "attestation": "unsigned local observation; not GUI health, enrollment, or CUI admission",
    }
    payload = json.dumps(record, sort_keys=True)
    if evidence_dir:
        directory = Path(evidence_dir)
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        # Exclusive, unique output: historical records (including signed ones)
        # are never opened or replaced. No URL, username, config or error text.
        fd, _ = tempfile.mkstemp(prefix="pi-desktop-", suffix=".json", dir=directory)
        with os.fdopen(fd, "w") as handle:
            handle.write(payload + "\n")
    if status_only:
        print(status)
    else:
        print(payload)
    print(f"Desktop shortcut: {status} (shortcut files only; GUI health not measured).", file=sys.stderr)


def validate_url(url):
    error = "Use an approved HTTP(S) app URL without credentials, query, or fragment."
    if not re.fullmatch(r"https?://[A-Za-z0-9.:\[\]-]+(?:/[A-Za-z0-9._~/\-]*)?", url):
        raise ValueError(error)
    parts = urlsplit(url)
    host = parts.hostname
    port = parts.port
    authority = (f"[{host}]" if host and ":" in host else host) or ""
    if port is not None:
        authority += f":{port}"
    if not host or parts.netloc.lower() != authority or (port is not None and not 1 <= port <= 65535):
        raise ValueError(error)
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        labels = host.rstrip(".").split(".")
        if not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label) for label in labels):
            raise ValueError(error) from None
        # Reject noncanonical numeric hosts browsers might reinterpret as IPs.
        if re.fullmatch(r"(?:0x[0-9a-f]+|[0-9]+)", labels[-1]):
            raise ValueError(error) from None
        local = host == "localhost" or host.endswith(".local")
    else:
        local = address.is_loopback or any(address in network for network in LOCAL_NETS)
    if parts.scheme == "http" and not local:
        raise ValueError("Use HTTPS for a Hub outside localhost, private IPs, or .local.")
    return url


def exists(path):
    return path.exists() or path.is_symlink()


def owned_file(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_uid != os.getuid():
        raise ShortcutConflict("An expected launcher file is missing or is not owned by this user.")
    return path.read_bytes()


def read_target(root):
    if not exists(root / "target-url"):
        raise ValueError("No app URL is configured. Ask the operator to reinstall the shortcut with the approved URL.")
    content = owned_file(root / "target-url").decode("ascii")
    return validate_url(content.removesuffix("\n"))


def desktop_folder():
    home = Path.home()
    tool = shutil.which("xdg-user-dir")
    raw = subprocess.check_output([tool, "DESKTOP"], text=True).rstrip("\n") if tool else str(home / "Desktop")
    folder = Path(raw)
    if not folder.is_absolute() or not folder.is_dir() or folder.stat().st_uid != os.getuid() or folder.resolve() == home.resolve():
        raise ValueError("No separate, current-user desktop folder was found. Set up the Pi desktop first.")
    return folder


def entry(root, role):
    # Desktop Entry Exec does not use shell syntax. Quote spaces; reject
    # special characters that need two levels of Desktop Entry escaping.
    if not root.is_absolute() or re.search(r'["\\$`%\x00-\x1f\x7f]', str(root)):
        raise ValueError("The launcher storage path must be absolute and use ordinary path characters.")
    return (
        "[Desktop Entry]\n"
        "Type=Application\n"
        f"Name={LABELS[role]}\n"
        "Comment=Open the approved local Guardian Posse app in your browser\n"
        f'Exec="{root / "launcher.py"}" open\n'
        f'Icon={root / ICON}\n'
        "Terminal=false\n"
        "Categories=Utility;\n"
    ).encode("utf-8")


def manage(action, url, role="generic"):
    if action == "install":
        validate_url(url)
        if not shutil.which("xdg-open"):
            raise ValueError("xdg-open is required on the Raspberry Pi desktop.")
    shortcut = desktop_folder() / (NAME + ".desktop")
    parent = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    root = parent / NAME
    desktop_bytes = entry(root, role)
    if action == "remove" and not exists(shortcut) and not exists(root):
        print("Guardian Posse Pi shortcut is already absent.")
        return
    parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        if exists(root) or exists(shortcut):
            if (root.is_symlink() or not root.is_dir() or root.stat().st_uid != os.getuid()
                    or {p.name for p in root.iterdir()} != MANAGED
                    or owned_file(shortcut) not in {entry(root, key) for key in LABELS}
                    or (owned_file(root / "launcher.py") != SCRIPT.read_bytes()
                        and hashlib.sha256(owned_file(root / "launcher.py")).hexdigest() not in PREVIOUS_LAUNCHERS)
                    or owned_file(root / ICON) != SCRIPT.with_name(ICON).read_bytes()):
                raise ShortcutConflict("Conflicting or changed launcher files were preserved. Review them manually.")
            if action == "remove":
                owned_file(root / "target-url")
                shortcut.unlink()
                for name in MANAGED:
                    (root / name).unlink()
                root.rmdir()
                print("Removed the Guardian Posse Pi shortcut. Services and app data were not changed.")
                return
            try:
                configured_url = read_target(root)
            except (OSError, ValueError):
                raise ShortcutConflict("The existing launcher URL is invalid or unreadable. Review it before reinstalling.") from None
            if configured_url != url:
                raise ShortcutConflict("A different app URL is already configured. Remove the known shortcut before reinstalling.")
            if owned_file(shortcut) != desktop_bytes:
                raise ShortcutConflict("A different Pi role is already configured. Remove the known shortcut before reinstalling.")
            if not os.access(root / "launcher.py", os.X_OK) or not os.access(shortcut, os.X_OK):
                raise ShortcutConflict("The existing shortcut or launcher is not executable. Review it before reinstalling.")
            print("Guardian Posse Pi shortcut is already installed for this URL.")
            return "already_present"
        if action == "remove":
            print("Guardian Posse Pi shortcut is already absent.")
            return
        payloads = [
            (root / "launcher.py", SCRIPT.read_bytes(), 0o700),
            (root / "target-url", (url + "\n").encode("ascii"), 0o600),
            (root / ICON, SCRIPT.with_name(ICON).read_bytes(), 0o644),
            (shortcut, desktop_bytes, 0o755),
        ]
        root.mkdir(mode=0o700)
        created = []
        try:
            for path, payload, mode in payloads:
                # Record ownership only after the exclusive open succeeds.
                with path.open("xb") as handle:
                    created.append(path)
                    handle.write(payload)
                    os.fchmod(handle.fileno(), mode)
        except OSError:
            for path in reversed(created):
                path.unlink()
            root.rmdir()
            raise
        print(f"Installed the Guardian Posse Pi shortcut: {shortcut}")
        return "created"
    finally:
        os.close(fd)


def install_automatically(url, role, desktop_user=None):
    """Installer entry: select a real desktop account, never root's desktop."""
    if not url:
        print("PI_DESKTOP_SKIPPED: this profile declares no GUI URL. "
              "An approved GP_DESKTOP_APP_URL may be supplied during installation.")
        return "skipped_agent_only"
    validate_url(url)
    if os.geteuid() == 0:
        selected = desktop_user or os.environ.get("SUDO_USER")
        if selected == "root":
            if desktop_user:
                raise ValueError("Select a non-root desktop user for this installation.")
            selected = None
        candidates = [account for account in pwd.getpwall()
                      if 1000 <= account.pw_uid < 65534
                      and Path(account.pw_dir).is_absolute()
                      and Path(account.pw_dir).is_dir()
                      and Path(account.pw_dir).stat().st_uid == account.pw_uid
                      and Path(account.pw_shell).name not in ("nologin", "false")]
        if selected:
            candidates = [account for account in candidates if account.pw_name == selected]
            if not candidates:
                raise ValueError("The selected desktop user is not an eligible local account.")
        if not candidates:
            print("PI_DESKTOP_SKIPPED: no desktop account exists on this headless target.")
            return "skipped_headless"
        if len(candidates) != 1:
            raise ValueError("Multiple local users exist. Set GP_DESKTOP_USER for this installation.")
        account = candidates[0]
        runner = shutil.which("runuser", path="/usr/sbin:/usr/bin:/sbin:/bin")
        if not runner:
            raise ValueError("runuser is required to install the shortcut without root ownership.")
        # The source checkout may be below /root. Stage read-only helper bytes
        # where the selected user can read them, without giving them write access.
        with tempfile.TemporaryDirectory(prefix="gp-pi-desktop-") as stage:
            directory = Path(stage)
            helper = directory / SCRIPT.name
            helper.write_bytes(SCRIPT.read_bytes())
            helper.chmod(0o644)
            icon = directory / ICON
            icon.write_bytes(SCRIPT.with_name(ICON).read_bytes())
            icon.chmod(0o644)
            directory.chmod(0o755)
            result = subprocess.run([
                runner, "-u", account.pw_name, "--", "env", "-i",
                f"HOME={account.pw_dir}", f"USER={account.pw_name}",
                f"LOGNAME={account.pw_name}", "PATH=/usr/local/bin:/usr/bin:/bin",
                "LANG=C.UTF-8", sys.executable, str(helper), "install-auto",
                "--url", url, "--role", role, "--status-only",
            ], check=False, capture_output=True, text=True)
            status = result.stdout.strip()
            if result.returncode == 0 and status in {"created", "already_present", "skipped_headless"}:
                return status
            if status == "blocked_conflict":
                raise ShortcutConflict("Conflicting launcher files were preserved. Review them manually.")
            raise ValueError("The desktop user could not install the shortcut. Review desktop setup.")
    if desktop_user and desktop_user != pwd.getpwuid(os.getuid()).pw_name:
        raise ValueError("Run the installer as the selected desktop user or through sudo.")
    # SSH installation on a Desktop OS still creates the icon. An active
    # DISPLAY is not required, but an actual separate desktop folder is.
    home = Path.home()
    tool = shutil.which("xdg-user-dir")
    raw = subprocess.check_output([tool, "DESKTOP"], text=True).rstrip("\n") if tool else str(home / "Desktop")
    folder = Path(raw)
    if folder.is_absolute() and (not exists(folder) or folder.resolve() == home.resolve()):
        print("PI_DESKTOP_SKIPPED: no desktop folder exists on this headless target.")
        return "skipped_headless"
    return manage("install", url, role)


def hub_gui_url(env_file):
    """Read only a literal frontend port; never execute a shell configuration."""
    port = os.environ.get("GUARDIAN_PORT")
    if not port:
        bindings = [line for line in Path(env_file).read_text(encoding="utf-8").splitlines()
                    if re.match(r"^\s*(?:export\s+)?GUARDIAN_PORT\s*=", line)]
        if len(bindings) > 1:
            raise ValueError("Multiple GUI port bindings exist. Supply GP_DESKTOP_APP_URL during installation.")
        if bindings:
            match = re.fullmatch(r"""\s*(?:export\s+)?GUARDIAN_PORT\s*=\s*(['"]?)([0-9]+)\1\s*(?:#.*)?""", bindings[0])
            if not match:
                raise ValueError("GUI port is not a literal. Supply GP_DESKTOP_APP_URL during installation.")
            port = match[2]
    port = port or "5173"  # Same maintained frontend default as offline/start.sh.
    if not re.fullmatch(r"[0-9]{1,5}", port) or not 1 <= int(port) <= 65535:
        raise ValueError("GUI port is invalid. Supply GP_DESKTOP_APP_URL during installation.")
    return f"http://127.0.0.1:{int(port)}/"


def show_error(message):
    print(f"Guardian Posse Pi: {message}", file=sys.stderr)
    if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
        return
    for tool, arguments in (
        ("zenity", ["--error", "--title=Guardian Posse Pi", f"--text={message}", "--no-markup"]),
        ("xmessage", ["-center", message]),
        ("notify-send", ["Guardian Posse Pi", message]),
    ):
        if exe := shutil.which(tool):
            try:
                if subprocess.run([exe, *arguments], check=False).returncode == 0:
                    return
            except OSError:
                continue


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def check_gui(url):
    """Read only the approved GUI's response headers; do not forward credentials."""
    opener = build_opener(ProxyHandler({}), NoRedirect())
    try:
        with opener.open(Request(url, headers={"Accept": "text/html"}), timeout=3) as response:
            if response.status != 200 or response.headers.get_content_type() != "text/html":
                raise ValueError("The configured local URL did not return a GUI. Verify the approved dashboard URL.")
    except HTTPError as error:
        with error:
            if error.code in (401, 403):
                return  # The browser may have a valid session; let it display its own sign-in or denial.
            location = error.headers.get("Location")
            if error.code in (301, 302, 303, 307, 308) and location:
                target = urlsplit(urljoin(url, location))
                original = urlsplit(url)
                if (target.scheme, target.netloc) == (original.scheme, original.netloc):
                    return
            raise ValueError(f"The configured GUI is unavailable (HTTP {error.code}). Check this Pi’s local app and URL.") from None
    except (URLError, TimeoutError):
        raise ValueError("The configured local GUI could not be reached. Check that the app is running and the approved URL is correct.") from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    install = commands.add_parser("install")
    install.add_argument("--url", required=True)
    install.add_argument("--role", choices=LABELS, default="generic")
    automatic = commands.add_parser("install-auto", help="Create the shortcut as part of installation.")
    automatic.add_argument("--url", default=os.environ.get("GP_DESKTOP_APP_URL", ""))
    automatic.add_argument("--role", choices=LABELS, default="generic")
    automatic.add_argument("--desktop-user", default=os.environ.get("GP_DESKTOP_USER"))
    automatic.add_argument("--hub-env-file", help="Read the offline Hub's literal GUI port.")
    automatic.add_argument("--evidence-dir", help="Write a new unsigned shortcut-only observation here.")
    automatic.add_argument("--status-only", action="store_true", help="Print only the bounded outcome on stdout.")
    commands.add_parser("remove")
    commands.add_parser("open", help=argparse.SUPPRESS)
    args = parser.parse_args()
    try:
        if sys.platform != "linux":
            raise ValueError("Pi desktop shortcuts require Linux.")
        if args.action == "install-auto":
            url = args.url or (hub_gui_url(args.hub_env_file) if args.hub_env_file else "")
            with redirect_stdout(sys.stderr):
                status = install_automatically(url, args.role, args.desktop_user)
            report_outcome(status, args.role, args.evidence_dir, args.status_only)
            return 0
        if os.geteuid() == 0:
            raise ValueError("Run on Linux as the intended desktop user, without sudo.")
        if args.action != "open":
            manage(args.action, getattr(args, "url", None), getattr(args, "role", "generic"))
            return 0
        url = read_target(SCRIPT.parent)
        if not shutil.which("xdg-open"):
            raise ValueError("No browser opener was found. Restore xdg-open on this desktop.")
        check_gui(url)
        if subprocess.run(["xdg-open", url], check=False).returncode:
            raise ValueError("The default browser could not open the configured app. Check your desktop browser settings.")
        return 0
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        if args.action == "install-auto":
            status = "blocked_conflict" if isinstance(error, ShortcutConflict) else "failed"
            try:
                report_outcome(status, args.role, args.evidence_dir, args.status_only)
            except OSError:
                # Never claim that the evidence was retained when storage failed.
                report_outcome("failed", args.role, status_only=args.status_only)
                print("Desktop shortcut evidence could not be saved.", file=sys.stderr)
        # Avoid displaying raw URL/configuration values, even on parse errors.
        message = str(error) if isinstance(error, ValueError) and not isinstance(error, UnicodeError) else "Check that the approved shortcut, URL file, and desktop setup are intact and readable."
        if args.action == "open":
            show_error(message)
        else:
            print(f"Guardian Posse Pi: {message}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
