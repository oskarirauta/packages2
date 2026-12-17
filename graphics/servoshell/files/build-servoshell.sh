#!/bin/sh
set -eu

: "${CARGO:?}" "${CARGO_HOME:?}" "${CARGO_FEATURES:?}"
: "${LIBCLANG_PATH:?}" "${MOZJS_ARCHIVE_IN_BUILD:?}" "${MOZJS_CACHE:?}"
: "${LLVM_OBJDUMP:?}"
: "${HOST_CC:?}" "${HOST_CXX:?}"
: "${PYTHON:?}"
: "${MOZJS_CLANG:?}" "${MOZJS_PATCH_DIR:?}" "${MOZJS_SOURCE_HASH:?}"
: "${MOZJS_SYS_VERSION:?}" "${PKG_BUILD_DIR:?}" "${PKG_INSTALL_DIR:?}"
: "${MOZJS_SYS_PATCH:?}" "${BINDGEN_EXTRA_CLANG_ARGS_x86_64_unknown_linux_musl:?}"
: "${RUSTC:?}" "${RUSTC_TARGET_ARCH:?}" "${TARGET_CC:?}" "${TARGET_CXX:?}"

# mozjs-sys treats an explicitly empty TARGET_STRIP as a command name. OpenWrt
# exports it empty for Cargo packages, so select this package's target strip
# tool explicitly instead of allowing the build script to run an empty path.
unset TARGET_STRIP
STRIP=$(command -v "${TARGET_CC%gcc}strip")
export STRIP

# mozjs-sys writes its archive into Cargo's target/<triple>/ directory for a
# cross build (alongside release/, not in target/ itself).
MOZJS_ARCHIVE_IN_BUILD="${PKG_BUILD_DIR}/target/${RUSTC_TARGET_ARCH}/libmozjs-${RUSTC_TARGET_ARCH}.tar.gz"
export MOZJS_ARCHIVE_IN_BUILD

mkdir -p "${PKG_BUILD_DIR}/tmp"

# Servo's mach bootstrap invokes Python through `python3`, and Mozilla's
# configure scripts use `python`. The OpenWrt build PATH puts hostpkg first,
# whose Python currently lacks _sqlite3; prefer the buildroot host Python for
# this package's native build tools while retaining the rest of PATH.
PATH="$(dirname "${PYTHON}"):${PATH}"
export PATH

cache_key=$(
	{
		printf '%s\n' \
			"mozjs-sys=${MOZJS_SYS_VERSION}" \
			"target=${RUSTC_TARGET_ARCH}" \
			"source=${MOZJS_SOURCE_HASH}" \
			"features=intl,jit,libz-sys" \
			"target-cflags=${TARGET_CFLAGS:-}" \
			"target-cxxflags=${TARGET_CXXFLAGS:-}" \
			"target-cppflags=${TARGET_CPPFLAGS:-}" \
			"bindgen-target-args=${BINDGEN_EXTRA_CLANG_ARGS_x86_64_unknown_linux_musl}"
		awk '
			/^\[\[package\]\]$/ {
				if (block != "" && selected) printf "%s", block
				block = $0 "\n"
				selected = 0
				next
			}
			{
				block = block $0 "\n"
				if ($0 == "name = \"mozjs\"" || $0 == "name = \"mozjs_sys\"") selected = 1
			}
			END { if (block != "" && selected) printf "%s", block }
		' "${PKG_BUILD_DIR}/Cargo.lock" | sha256sum
		sha256sum "${MOZJS_SYS_PATCH}"
		"${TARGET_CC}" --version | sed -n '1p'
		"${TARGET_CXX}" --version | sed -n '1p'
		"${RUSTC}" -Vv
		"${MOZJS_CLANG}" --version | sed -n '1p'
		"${LLVM_OBJDUMP}" --version | sed -n '1p'
		"${HOST_CC}" --version | sed -n '1p'
		"${HOST_CXX}" --version | sed -n '1p'
		"${PYTHON}" --version 2>&1
		"${PYTHON}" -c 'import sqlite3; print(sqlite3.sqlite_version)'
	} | sha256sum | awk '{print $1}'
)

cache_key_file="${MOZJS_CACHE}.key"
cache_hash=$(sha256sum "${MOZJS_CACHE}" 2>/dev/null | awk '{print $1}' || true)
cached_key=
cached_hash=
if [ -s "${MOZJS_CACHE}" ] && [ -s "${cache_key_file}" ]; then
	read -r cached_key cached_hash < "${cache_key_file}"
fi

if [ "${MOZJS_CACHE_SEED_ONLY:-0}" = 1 ]; then
	test -s "${MOZJS_ARCHIVE_IN_BUILD}"
	cache_tmp="${MOZJS_CACHE}.tmp"
	key_tmp="${cache_key_file}.tmp"
	install -m 0644 "${MOZJS_ARCHIVE_IN_BUILD}" "${cache_tmp}"
	printf '%s %s\n' "${cache_key}" "$(sha256sum "${cache_tmp}" | awk '{print $1}')" > "${key_tmp}"
	mv -f "${cache_tmp}" "${MOZJS_CACHE}"
	mv -f "${key_tmp}" "${cache_key_file}"
	exit 0
fi

# A successful mozjs-sys source build creates this archive before Cargo builds
# the rest of Servo. Preserve it even if a later frontend crate fails; the
# independent mozjs key allows corrected frontend builds to reuse SpiderMonkey.
if [ -z "${cache_hash}" ] && [ -s "${MOZJS_ARCHIVE_IN_BUILD}" ]; then
	cache_tmp="${MOZJS_CACHE}.tmp"
	key_tmp="${cache_key_file}.tmp"
	install -m 0644 "${MOZJS_ARCHIVE_IN_BUILD}" "${cache_tmp}"
	{
		printf '%s %s\n' "${cache_key}" "$(sha256sum "${cache_tmp}" | awk '{print $1}')"
	} > "${key_tmp}"
	mv -f "${cache_tmp}" "${MOZJS_CACHE}"
	mv -f "${key_tmp}" "${cache_key_file}"
	cache_hash=$(sha256sum "${MOZJS_CACHE}" | awk '{print $1}')
	read -r cached_key cached_hash < "${cache_key_file}"
fi

# Patch only the lockfile-selected mozjs-sys source for this build, then
# restore it on every normal exit path. Prefer the package's immutable vendor
# tree; retain the registry-source fallback for older source archives.
"${CARGO}" fetch --locked --offline --manifest-path "${PKG_BUILD_DIR}/ports/servoshell/Cargo.toml"
mozjs_sys_build=
if [ -d "${PKG_BUILD_DIR}/vendor" ]; then
	mozjs_sys_build=$(find "${PKG_BUILD_DIR}/vendor" -path "*/mozjs_sys-${MOZJS_SYS_VERSION}/build.rs" -print -quit)
fi
if [ -z "${mozjs_sys_build}" ] && [ -d "${CARGO_HOME}/registry/src" ]; then
	mozjs_sys_build=$(find "${CARGO_HOME}/registry/src" -path "*/mozjs_sys-${MOZJS_SYS_VERSION}/build.rs" -print -quit)
fi
test -n "${mozjs_sys_build}"
mozjs_sys_dir=$(dirname "${mozjs_sys_build}")
mozjs_sys_backup="${PKG_BUILD_DIR}/tmp/mozjs-sys-build.rs.upstream"
cp -p "${mozjs_sys_build}" "${mozjs_sys_backup}"
restore_patched_cargo_sources() {
	cp -p "${mozjs_sys_backup}" "${mozjs_sys_build}"
	rm -f "${mozjs_sys_backup}"
}
trap restore_patched_cargo_sources EXIT HUP INT TERM
patch --silent -d "${mozjs_sys_dir}" -p1 < "${MOZJS_SYS_PATCH}"

# zbus-lockstep's proc macro otherwise finds the vendor/xml directory from the
# macro crate's manifest, which lacks AT-SPI's signal definitions.
LOCKSTEP_XML_PATH="${PKG_BUILD_DIR}/vendor/atspi-common/xml"
export LOCKSTEP_XML_PATH

set -- install -v \
	--profile release \
	--offline \
	--root "${PKG_INSTALL_DIR}" \
	--path "${PKG_BUILD_DIR}/ports/servoshell" \
	--features "${CARGO_FEATURES}" \
	--locked --no-default-features --bin servoshell -j2

if [ -n "${cache_hash}" ] && [ "${cached_key}" = "${cache_key}" ] && [ "${cached_hash}" = "${cache_hash}" ]; then
	MOZJS_ARCHIVE="${MOZJS_CACHE}" "${CARGO}" "$@"
else
	MOZJS_FROM_SOURCE=1 MOZJS_CREATE_ARCHIVE=1 "${CARGO}" "$@"
	test -s "${MOZJS_ARCHIVE_IN_BUILD}"
	cache_tmp="${MOZJS_CACHE}.tmp"
	key_tmp="${cache_key_file}.tmp"
	install -m 0644 "${MOZJS_ARCHIVE_IN_BUILD}" "${cache_tmp}"
	{
		printf '%s %s\n' "${cache_key}" "$(sha256sum "${cache_tmp}" | awk '{print $1}')"
	} > "${key_tmp}"
	mv -f "${cache_tmp}" "${MOZJS_CACHE}"
	mv -f "${key_tmp}" "${cache_key_file}"
fi
