include $(TOPDIR)/rules.mk

PKG_NAME:=servoshell
PKG_VERSION:=0.6.0
PKG_RELEASE:=3

PKG_SOURCE:=servoshell-$(PKG_VERSION)-vendor.tar.zst
PKG_SOURCE_URL:=@OPENWRT
PKG_HASH:=f171e522c94e7b3dda344c2f7f585f399e8d9db517048fd6a8f2ceb1c20ffbdd
PKG_SOURCE_PROTO:=cargo-vendor-github
PKG_VENDOR_REPO:=servo/servo
PKG_VENDOR_TAG:=v$(PKG_VERSION)
PKG_VENDOR_HASH:=6ebdae5bcf72bc00b6d3db5bdf1fe029acd66d8af67d895153b38fc139da289f
PKG_BUILD_DIR:=$(BUILD_DIR)/servo-$(PKG_VERSION)

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MPL-2.0
PKG_LICENSE_FILES:=LICENSE
PKG_BUILD_DEPENDS:=llvm/host python3/host
PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/rust-package.mk

# Servo's pinned SpiderMonkey crate has no musl x86_64 release archive.
# Build it from its crate-bundled ESR153 sources and cache only a target/toolchain
# matched archive in DL_DIR for reuse across Servoshell frontend rebuilds.
MOZJS_SYS_VERSION:=153.3.0-0
ACCESSKIT_WINIT_VERSION:=0.32.2
MOZJS_CACHE:=$(DL_DIR)/mozjs-$(MOZJS_SYS_VERSION)-$(RUSTC_TARGET_ARCH)-gcc$(GCC_VERSION)-rust$(RUST_VERSION).tar.gz
MOZJS_CACHE_KEY:=$(MOZJS_CACHE).key
MOZJS_ARCHIVE_IN_BUILD:=$(PKG_BUILD_DIR)/target/libmozjs-$(RUSTC_TARGET_ARCH).tar.gz
MOZJS_CLANG_DIR:=$(STAGING_DIR_HOST)/llvm-mesa-22.1.5.$(HOST_OS)-$(HOST_ARCH)
MOZJS_TARGET_TRIPLE:=$(shell $(TARGET_CXX) -dumpmachine)
MOZJS_GCC_INCLUDE:=$(TOOLCHAIN_DIR)/lib/gcc/$(MOZJS_TARGET_TRIPLE)/$(GCC_VERSION)/include
MOZJS_CXX_INCLUDE:=$(TOOLCHAIN_DIR)/$(MOZJS_TARGET_TRIPLE)/include/c++/$(GCC_VERSION)
MOZJS_CXX_TARGET_INCLUDE:=$(MOZJS_CXX_INCLUDE)/$(MOZJS_TARGET_TRIPLE)
MOZJS_CXX_BACKWARD_INCLUDE:=$(MOZJS_CXX_INCLUDE)/backward
MOZJS_TARGET_INCLUDE:=$(TOOLCHAIN_DIR)/$(MOZJS_TARGET_TRIPLE)/include
MOZJS_TARGET_SYSROOT_INCLUDE:=$(STAGING_DIR)/root-x86/usr/include

RUST_PKG_FEATURES:=baked-in-resources,dynamic_freetype,gamepad,js_jit,webgl,webcrypto,media-gstreamer
CARGO_PKG_ARGS+=--no-default-features --bin servoshell

define Package/servoshell
  SECTION:=utils
  CATEGORY:=Utilities
  SUBMENU:=Wayland
  TITLE:=Servo demonstration browser shell
  URL:=https://servo.org/
  DEPENDS:=$(RUST_PKG_DEPENDS) +ca-certificates +fontconfig +glib2 +gstreamer1-libs +gst1-plugins-base +gst1-plugins-good +libfreetype +libgst1app +libgst1audio +libgst1gl +libgst1play +libgst1sdp +libgst1video +libgst1webrtc +libgstreamer1 +libmesa +libstdcpp +libudev-zero +libwayland +libxkbcommon
endef

define Package/servoshell/description
 Servo's optional native Wayland browser shell for INTREPID's display
 demonstration environment. It does not start automatically.
endef

define Build/Compile
	+$(CARGO_PKG_VARS) \
		LIBCLANG_PATH='$(MOZJS_CLANG_DIR)/lib' \
		LLVM_OBJDUMP='$(MOZJS_CLANG_DIR)/bin/llvm-objdump' \
		HOST_CC='$(HOSTCC_NOCACHE)' \
		HOST_CXX='$(HOSTCXX_NOCACHE)' \
		PYTHON='$(STAGING_DIR_HOST)/bin/python3' \
		TARGET_CXX='$(TARGET_CXX_NOCACHE)' \
		TARGET_AR='$(TARGET_AR)' \
		TARGET_CXXFLAGS='$(filter-out -fhonour-copts -Wl%,$(TARGET_CXXFLAGS)) $(TARGET_CPPFLAGS)' \
		TARGET_CPPFLAGS='$(TARGET_CPPFLAGS)' \
		BINDGEN_EXTRA_CLANG_ARGS_x86_64_unknown_linux_musl='--target=$(MOZJS_TARGET_TRIPLE) -nostdinc -resource-dir=$(MOZJS_CLANG_DIR)/lib/clang/22 -isystem $(MOZJS_CLANG_DIR)/lib/clang/22/include -isystem $(MOZJS_CXX_INCLUDE) -isystem $(MOZJS_CXX_TARGET_INCLUDE) -isystem $(MOZJS_CXX_BACKWARD_INCLUDE) -isystem $(MOZJS_GCC_INCLUDE) -isystem $(MOZJS_TARGET_INCLUDE) -isystem $(MOZJS_TARGET_SYSROOT_INCLUDE) -isystem $(STAGING_DIR)/usr/include' \
		TARGET_STRIP='$(TARGET_STRIP)' \
		RUSTC='$(RUSTC)' \
		RUST_TARGET_WRAPPER='$(TOPDIR)/scripts/rust-target-wrapper.sh' \
		RUSTC_WRAPPER='$(CURDIR)/files/rustc-wrapper.sh' \
		CARGO='$(CARGO)' \
		CARGO_PROFILE_RELEASE_STRIP=debuginfo \
		CARGO_INCREMENTAL=0 \
		TMPDIR='$(PKG_BUILD_DIR)/tmp' \
		RUSTUP_TOOLCHAIN=none \
		MOZJS_SYS_VERSION='$(MOZJS_SYS_VERSION)' \
		MOZJS_SOURCE_HASH='$(PKG_VENDOR_HASH)' \
		MOZJS_CACHE='$(MOZJS_CACHE)' \
		MOZJS_ARCHIVE_IN_BUILD='$(MOZJS_ARCHIVE_IN_BUILD)' \
		MOZJS_CLANG='$(MOZJS_CLANG_DIR)/bin/clang' \
		MOZJS_SYS_PATCH='$(CURDIR)/files/mozjs-sys-bindgen-cross.patch' \
		CARGO_FEATURES='$(RUST_PKG_FEATURES)' \
		RUSTC_TARGET_ARCH='$(RUSTC_TARGET_ARCH)' \
		MOZJS_PATCH_DIR='$(CURDIR)/patches' \
		PKG_BUILD_DIR='$(PKG_BUILD_DIR)' \
		PKG_INSTALL_DIR='$(PKG_INSTALL_DIR)' \
		$(CURDIR)/files/build-servoshell.sh
endef

# Cargo resolves registry crate features from the crates.io index. Patch the
# locked, checksum-verified AccessKit crate as a path dependency so Wayland-only
# feature selection is visible to Cargo's resolver.
ACCESSKIT_WINIT_CRATE:=$(CURDIR)/files/accesskit_winit-$(ACCESSKIT_WINIT_VERSION).crate

# These vendored mozjs glue crates include upstream Cargo.lock files for the
# wider mozjs workspace. Their cbindgen build scripts run Cargo metadata as
# standalone packages, so discard those locks and resolve from Servo's vendor
# tree; remove the corresponding checksum entries as well.
define Servoshell/PrepareVendor
	mkdir -p $(PKG_BUILD_DIR)/patched/accesskit_winit-$(ACCESSKIT_WINIT_VERSION)
	echo '1fe9a94394896352cc4660ca2288bd4ef883d83238853c038b44070c8f134313  $(ACCESSKIT_WINIT_CRATE)' | sha256sum -c -
	tar -xzf $(ACCESSKIT_WINIT_CRATE) --strip-components=1 -C $(PKG_BUILD_DIR)/patched/accesskit_winit-$(ACCESSKIT_WINIT_VERSION)
	patch --silent -d $(PKG_BUILD_DIR)/patched/accesskit_winit-$(ACCESSKIT_WINIT_VERSION) -p1 < $(CURDIR)/files/accesskit-winit-no-x11-default.patch
	$(STAGING_DIR_HOST)/bin/python3 $(CURDIR)/files/prune-mozjs-locks.py $(PKG_BUILD_DIR)/vendor
endef
Hooks/Prepare/Post += Servoshell/PrepareVendor

define Package/servoshell/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/bin/servoshell $(1)/usr/bin/servoshell
endef

$(eval $(call BuildPackage,servoshell))
