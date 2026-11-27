#!/bin/sh
#
# collect-firmware.sh — build-time helper for the splash-initrd package.
#
# Copies just the selected microcode and i915 DMC blobs out of the
# intel-microcode and linux-firmware build trees. Kept as a script rather than
# inline shell in the Makefile so the quoting stays readable and so it can be
# run by hand while developing the package.
#
#   collect-firmware.sh <build_dir> <dest> "<ucode files>" "<dmc files>" \
#       <intel-microcode-version> <linux-firmware-version>

set -eu

BUILD_DIR=${1:?build_dir}
DEST=${2:?dest}
UCODE_FILES=${3:-}
DMC_FILES=${4:-}
INTEL_MICROCODE_VERSION=${5:?intel-microcode package version}
LINUX_FIRMWARE_VERSION=${6:?linux-firmware package version}

fail() { echo "collect-firmware: $*" >&2; exit 1; }

mkdir -p "$DEST/intel-ucode" "$DEST/i915"

if [ -n "$UCODE_FILES" ]; then
	src="$BUILD_DIR/Intel-Linux-Processor-Microcode-Data-Files-microcode-$INTEL_MICROCODE_VERSION/intel-ucode"
	[ -d "$src" ] || fail "intel-microcode $INTEL_MICROCODE_VERSION source tree not found: $src"
	for f in $UCODE_FILES; do
		[ -r "$src/$f" ] || fail "no such microcode file: $f (looked in $src)"
		cp "$src/$f" "$DEST/intel-ucode/"
	done
fi

if [ -n "$DMC_FILES" ]; then
	src="$BUILD_DIR/linux-firmware-$LINUX_FIRMWARE_VERSION/i915"
	[ -d "$src" ] || fail "linux-firmware $LINUX_FIRMWARE_VERSION source tree not found: $src"
	for f in $DMC_FILES; do
		[ -r "$src/$f" ] || fail "no such i915 firmware: $f (looked in $src)"
		cp "$src/$f" "$DEST/i915/"
	done
fi

echo "collect-firmware: ${UCODE_FILES:-none} / ${DMC_FILES:-none}"
