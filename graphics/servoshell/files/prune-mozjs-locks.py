#!/usr/bin/env python3
"""Remove independent-workspace lockfiles from vendored mozjs glue crates."""

import json
import hashlib
import sys
from pathlib import Path


vendor_dir = Path(sys.argv[1])
crates = (
    "mozjs_collator_glue",
    "mozjs_locale_glue",
    "mozjs_normalizer_glue",
    "mozjs_properties_glue",
    "mozjs_unicode_bidi_ffi",
)

for crate in crates:
    crate_dir = vendor_dir / crate
    checksum_path = crate_dir / ".cargo-checksum.json"
    lock_path = crate_dir / "Cargo.lock"

    checksums = json.loads(checksum_path.read_text())
    checksums["files"].pop("Cargo.lock", None)
    checksum_path.write_text(json.dumps(checksums, separators=(",", ":")) + "\n")
    lock_path.unlink(missing_ok=True)

# The zbus-lockstep macro needs to tolerate extensionless entries in its XML
# directory. Its source is patched through the package patch series, so update
# Cargo's vendored-file checksum to match that reproducible source patch.
crate_dir = vendor_dir / "zbus-lockstep-macros"
source_path = crate_dir / "src/lib.rs"
checksum_path = crate_dir / ".cargo-checksum.json"
checksums = json.loads(checksum_path.read_text())
checksums["files"]["src/lib.rs"] = hashlib.sha256(source_path.read_bytes()).hexdigest()
checksum_path.write_text(json.dumps(checksums, separators=(",", ":")) + "\n")
