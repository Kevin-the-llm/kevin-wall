#!/usr/bin/env python3
"""Hide the mouse pointer on the wall. Run ON the Pi; idempotent.

    python3 hide-cursor.py            # install the theme and select it
    python3 hide-cursor.py --undo     # back to the system pointer

WHY NOT CSS: `cursor: none` in MagicMirror's custom.css only applies once the
pointer MOVES over the page. The wall has no mouse plugged in, so the pointer
never moves and the arrow labwc parked at boot stays on the calendar forever.

So the fix is one level down, in the compositor: an Xcursor theme whose every
pointer is a single transparent pixel, selected with XCURSOR_THEME in the
user's labwc environment file (which overrides /etc/xdg/labwc/environment).
It covers every cursor name the system theme defines, so no fallback to a
visible default can happen. Takes effect on `labwc --reconfigure` (no sudo;
see README.md) or the next boot.

No xcursorgen on the Pi, so the file is written directly; the Xcursor format
is a small fixed header plus ARGB pixels.
"""
import os
import struct
import sys

THEME = "blank-cursor"
HOME = os.path.expanduser("~")
ICONS = os.path.join(HOME, ".local", "share", "icons", THEME)
ENV = os.path.join(HOME, ".config", "labwc", "environment")
SYSTEM_ENV = "/etc/xdg/labwc/environment"
LINE = f"XCURSOR_THEME={THEME}"

# Names used when the system theme cannot be read: the ones labwc and
# Chromium actually ask for.
BASE_NAMES = ["left_ptr", "default", "arrow", "top_left_arrow", "pointer",
              "hand1", "hand2", "text", "xterm", "wait", "watch", "progress",
              "left_ptr_watch", "crosshair", "grabbing", "grab", "move",
              "not-allowed", "all-scroll"]


def xcursor_blank(size: int = 24) -> bytes:
    """A valid Xcursor file holding one fully transparent 1x1 image."""
    image_type, header = 0xFFFD0002, 36
    toc_pos = 16 + 12                     # file header + one TOC entry
    head = struct.pack("<4sIII", b"Xcur", 16, 0x10000, 1)
    toc = struct.pack("<III", image_type, size, toc_pos)
    chunk = struct.pack("<IIIIIIIII", header, image_type, size, 1,
                        1, 1, 0, 0, 0)    # w, h, xhot, yhot, delay
    return head + toc + chunk + struct.pack("<I", 0)  # ARGB 0 = transparent


def system_theme() -> str:
    try:
        for line in open(SYSTEM_ENV):
            if line.startswith("XCURSOR_THEME="):
                return line.split("=", 1)[1].strip()
    except OSError:
        pass
    return "default"


def cursor_names() -> list:
    names = set(BASE_NAMES)
    d = f"/usr/share/icons/{system_theme()}/cursors"
    if os.path.isdir(d):
        names.update(os.listdir(d))
    return sorted(names)


def env_lines() -> list:
    try:
        return open(ENV).read().splitlines()
    except OSError:
        return []


def write_env(lines: list) -> None:
    os.makedirs(os.path.dirname(ENV), exist_ok=True)
    with open(ENV, "w") as f:
        f.write("\n".join(lines).rstrip("\n") + "\n")


def install() -> None:
    cursors = os.path.join(ICONS, "cursors")
    os.makedirs(cursors, exist_ok=True)
    with open(os.path.join(ICONS, "index.theme"), "w") as f:
        f.write(f"[Icon Theme]\nName={THEME}\nComment=Invisible pointer "
                "for the Kevin wall (hide-cursor.py)\n")
    with open(os.path.join(cursors, "left_ptr"), "wb") as f:
        f.write(xcursor_blank())
    n = 0
    for name in cursor_names():
        if name == "left_ptr" or "/" in name:
            continue
        link = os.path.join(cursors, name)
        if os.path.lexists(link):
            os.remove(link)
        os.symlink("left_ptr", link)
        n += 1
    lines = [l for l in env_lines() if not l.startswith("XCURSOR_THEME=")]
    write_env(lines + [LINE])
    print(f"installed {THEME} ({n + 1} cursor names); {ENV} selects it.")
    print("Apply it with `labwc --reconfigure` (see README.md) or a reboot.")


def undo() -> None:
    write_env([l for l in env_lines() if l != LINE])
    print(f"removed {LINE} from {ENV}; `labwc --reconfigure` or a reboot "
          "brings the pointer back.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--undo"]:
        undo()
    else:
        install()
