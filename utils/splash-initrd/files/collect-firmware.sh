#!/bin/sh
#
# collect-firmware.sh — build-time helper for the splash-initrd package.
#
# Copies just the selected microcode and i915 DMC blobs out of the
# intel-microcode and linux-firmware build trees. Kept as a script rather than
# inline shell in the Makefile so the quoting stays readable and so it can be
# run by hand while developing the package.
#
#   collect-firmware.sh <intel-ucode-dir> <i915-firmware-dir> <dest> \
#       "<ucode files>" "<dmc files>"

set -eu

UCODE_SOURCE_DIR=${1:?intel-ucode source directory}
I915_SOURCE_DIR=${2:?i915 firmware source directory}
DEST=${3:?destination directory}
UCODE_FILES=${4:-}
DMC_FILES=${5:-}

fail() { echo "collect-firmware: $*" >&2; exit 1; }

mkdir -p "$DEST/intel-ucode" "$DEST/i915"

if [ -n "$UCODE_FILES" ]; then
	[ -d "$UCODE_SOURCE_DIR" ] || fail "intel-microcode source tree not found: $UCODE_SOURCE_DIR"
	for f in $UCODE_FILES; do
		[ -r "$UCODE_SOURCE_DIR/$f" ] || fail "no such microcode file: $f (looked in $UCODE_SOURCE_DIR)"
		cp "$UCODE_SOURCE_DIR/$f" "$DEST/intel-ucode/"
	done
fi

if [ -n "$DMC_FILES" ]; then
	[ -d "$I915_SOURCE_DIR" ] || fail "linux-firmware source tree not found: $I915_SOURCE_DIR"
	for f in $DMC_FILES; do
		[ -r "$I915_SOURCE_DIR/$f" ] || fail "no such i915 firmware: $f (looked in $I915_SOURCE_DIR)"
		cp "$I915_SOURCE_DIR/$f" "$DEST/i915/"
	done
fi

echo "collect-firmware: ${UCODE_FILES:-none} / ${DMC_FILES:-none}"
