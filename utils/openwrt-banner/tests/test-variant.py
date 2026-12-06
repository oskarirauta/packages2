#!/usr/bin/env python3
"""Exercise optional variant rendering against all built-in banner layouts."""
import pathlib
import subprocess
import sys
import tempfile

if len(sys.argv) not in (2, 3):
    raise SystemExit(f"usage: {sys.argv[0]} BANNER [UPSTREAM_1_3_2_BANNER]")

banner = pathlib.Path(sys.argv[1])
reference = pathlib.Path(sys.argv[2]) if len(sys.argv) == 3 else None
logos = ["none", "classic", "classic2", "modern", "tiny", "small", "thin",
         "simple", "round", "graffiti", "sport", "paint", "blocky"]
subtitles = ["none", "plain", "extended", "thintext", "italy", "italy_wide",
             "bold", "large"]

def run(binary, *args, check=True):
    return subprocess.run([str(binary), *args], stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, check=check)

for logo in logos:
    for subtitle in subtitles:
        args = ("--logo", logo, "--subtitle", subtitle)
        default = run(banner, *args).stdout
        if reference is not None:
            assert default == run(reference, *args).stdout, ("feature-off changed", logo, subtitle)
        tagged = run(banner, *args, "--variant", "sysroot").stdout
        assert tagged.count(b"[sysroot]") == 1, ("missing/duplicate label", logo, subtitle)
        assert tagged.count(b"\n") == default.count(b"\n"), ("height changed", logo, subtitle)

with tempfile.TemporaryDirectory(prefix="banner-variant-") as temp:
    custom = pathlib.Path(temp) / "custom.logo"
    custom.write_text("CUSTOM ART\nSECOND LINE\n", encoding="utf-8")
    plain = run(banner, "--file", str(custom)).stdout
    tagged = run(banner, "--file", str(custom), "--variant", "recovery").stdout
    assert b"CUSTOM ART\n SECOND LINE" in tagged
    assert tagged.count(b"[recovery]") == 1
    assert tagged.count(b"\n") == plain.count(b"\n")

# Unknown text is valid because --variant is deliberately generic, not an enum.
assert b"[unknown-state]" in run(banner, "--variant", "unknown-state").stdout
assert run(banner, "--variant", check=False).returncode != 0
for value in ("x" * 33, "界" * 17, "bad\x1b[31m", "line\nbreak", "\u0301"):
    assert run(banner, "--variant", value, check=False).returncode != 0, repr(value)
assert run(banner, "--variant", "界").returncode == 0
assert run(banner, "--help").returncode == 0
assert run(banner, "--version").returncode == 0
# Invalid UTF-8 argv is representable on POSIX and must be rejected cleanly.
invalid = subprocess.run([str(banner), b"--variant", b"\xff"], stdout=subprocess.PIPE,
                         stderr=subprocess.PIPE)
assert invalid.returncode != 0
print("PASS: 104 themes; optional output height; custom logo; missing, arbitrary, long, control, malformed UTF-8 and wide-Unicode inputs")
