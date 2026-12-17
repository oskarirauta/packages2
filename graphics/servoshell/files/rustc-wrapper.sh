#!/bin/sh
# SPDX-License-Identifier: MIT

rustc=$1
shift

build_script=0
has_target=0
previous=
for arg do
	case "$arg" in
		--crate-name)
			previous=crate-name
			;;
		build_script_build)
			[ "$previous" = crate-name ] && build_script=1
			previous=
			;;
		--target|--target=*)
			has_target=1
			previous=
			;;
		*)
			previous=
			;;
	esac
done

if [ "$build_script" -eq 1 ] && [ "$has_target" -eq 0 ]; then
	exec "$rustc" "$@" -C target-feature=-crt-static
fi

exec "$RUST_TARGET_WRAPPER" "$rustc" "$@"
