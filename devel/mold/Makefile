
include $(TOPDIR)/rules.mk

PKG_NAME:=mold
PKG_VERSION:=3.0.0
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/rui314/mold/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=1dee837e227b0c3f2661def602ef8ddc0b889ae5b1d28c1ddec5f29e08e5ceb5

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
PKG_BUILD_PARALLEL:=0
PKG_BUILD_DEPENDS:=rust/host zlib

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/rust/rust-package.mk

define Package/mold
  SECTION:=devel
  CATEGORY:=Development
  TITLE:=a modern linker
  DEPENDS:=+zlib
endef

define Package/mold/description
  mold is a faster drop-in replacement for existing Unix linkers. It is several times quicker than the LLVM lld linker.
endef

MOLD_CARGO_TARGET_DIR:=$(PKG_BUILD_DIR)/cargo-target

define Build/Compile
	+cd '$(PKG_BUILD_DIR)' && env $(CARGO_PKG_VARS) \
		CARGO_TARGET_DIR='$(MOLD_CARGO_TARGET_DIR)' \
		CARGO='$(STAGING_DIR)/host/bin/cargo' \
		RUSTC='$(STAGING_DIR)/host/bin/rustc' \
		RUSTUP_TOOLCHAIN=none \
		ZLIB_SYS_USE_PKG_CONFIG=1 \
		CARGO_BUILD_JOBS=1 \
		'$(STAGING_DIR)/host/bin/cargo' build --release --locked --package mold-cli
endef

define Build/Install
	$(INSTALL_DIR) $(PKG_INSTALL_DIR)/usr/bin $(PKG_INSTALL_DIR)/usr/lib/mold
	$(INSTALL_BIN) $(MOLD_CARGO_TARGET_DIR)/$(RUSTC_TARGET_ARCH)/release/mold $(PKG_INSTALL_DIR)/usr/bin/mold
	$(INSTALL_BIN) $(MOLD_CARGO_TARGET_DIR)/$(RUSTC_TARGET_ARCH)/release/mold-wrapper.so $(PKG_INSTALL_DIR)/usr/lib/mold/mold-wrapper.so
endef

define Package/mold/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/usr/lib/mold $(1)/usr/libexec/mold
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/usr/bin/mold $(1)/usr/bin
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/mold/mold-wrapper.so $(1)/usr/lib/mold
	$(LN) mold $(1)/usr/bin/ld.mold
	$(LN) ../../bin/mold $(1)/usr/libexec/mold/ld
endef

$(eval $(call BuildPackage,mold))
