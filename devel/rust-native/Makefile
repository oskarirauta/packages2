# SPDX-License-Identifier: GPL-2.0-only

include $(TOPDIR)/rules.mk
include $(INCLUDE_DIR)/rust-values.mk

PKG_NAME:=rust-native
PKG_VERSION:=$(RUST_VERSION)
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0 MIT

RUST_NATIVE_TARGET:=x86_64-unknown-linux-musl
RUST_NATIVE_COMPONENTS:=rustc cargo rust-std
RUST_NATIVE_FILES:=$(foreach component,$(RUST_NATIVE_COMPONENTS),$(DL_DIR)/$(component)-$(PKG_VERSION)-$(RUST_NATIVE_TARGET).tar.xz)

include $(INCLUDE_DIR)/package.mk

define Download/rust-native-rustc
  URL:=$(RUST_DIST_URL)
  FILE:=rustc-$(PKG_VERSION)-$(RUST_NATIVE_TARGET).tar.xz
  HASH:=034e2cfea9551483c8cedbf89e52d045b89dcf860ab73aae618c89b1a87b0f18
endef
$(eval $(call Download,rust-native-rustc))

define Download/rust-native-cargo
  URL:=$(RUST_DIST_URL)
  FILE:=cargo-$(PKG_VERSION)-$(RUST_NATIVE_TARGET).tar.xz
  HASH:=f70f6f9b251a2d9cbb0f5792c612fde478e06cfa76abb639aceaada2c6453b1f
endef
$(eval $(call Download,rust-native-cargo))

define Download/rust-native-std
  URL:=$(RUST_DIST_URL)
  FILE:=rust-std-$(PKG_VERSION)-$(RUST_NATIVE_TARGET).tar.xz
  HASH:=1dd241eaeb19ff3b5180461c77bdee93d6cafc669eda9de834e7c06b0ec3ca95
endef
$(eval $(call Download,rust-native-std))

define Package/rust-native
  SECTION:=Devel
  CATEGORY:=Development
  SUBMENU:=Development tools
  TITLE:=Native Rust compiler and Cargo for INTREPID
  DEPENDS:=@TARGET_x86_64 +libgcc
  URL:=https://www.rust-lang.org/
endef

define Package/rust-native/description
  Optional native Rust development toolchain for x86_64 INTREPID systems.
  Includes rustc, Cargo and the x86_64-unknown-linux-musl standard library.
  This package is not selected by default and is separate from the buildroot
  host toolchain used to cross-compile Rust packages.
endef

define Build/Prepare
	$(INSTALL_DIR) $(PKG_BUILD_DIR)/unpacked $(PKG_INSTALL_DIR)
	$(foreach file,$(RUST_NATIVE_FILES),$(TAR) -xf $(file) -C $(PKG_BUILD_DIR)/unpacked;)
	for installer in $(PKG_BUILD_DIR)/unpacked/*/install.sh; do \
		$(BASH) "$$$$installer" --prefix=$(PKG_INSTALL_DIR) --disable-ldconfig; \
	done
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/rust-native/install
	$(CP) $(PKG_INSTALL_DIR)/. $(1)/
endef

$(eval $(call BuildPackage,rust-native))
