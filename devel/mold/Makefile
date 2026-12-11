
include $(TOPDIR)/rules.mk

PKG_NAME:=mold
PKG_VERSION:=3.0.0
PKG_RELEASE:=2

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION)-vendor.tar.zst
PKG_HASH:=8a45c9eee904b9be628b0753759669e78d946250ba85bd9b4230412450f911f8
PKG_SOURCE_URL:=@OPENWRT
PKG_SOURCE_PROTO:=cargo-vendor-github
PKG_VENDOR_REPO:=rui314/mold
PKG_VENDOR_TAG:=v$(PKG_VERSION)
PKG_VENDOR_HASH:=1dee837e227b0c3f2661def602ef8ddc0b889ae5b1d28c1ddec5f29e08e5ceb5

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
PKG_BUILD_PARALLEL:=0
PKG_BUILD_DEPENDS:=zlib

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/rust-package.mk

define Package/mold
  SECTION:=devel
  CATEGORY:=Development
  TITLE:=a modern linker
  DEPENDS:=$(RUST_PKG_DEPENDS) +zlib
endef

define Package/mold/description
  mold is a faster drop-in replacement for existing Unix linkers. It is several times quicker than the LLVM lld linker.
endef

MOLD_CARGO_TARGET_DIR:=$(PKG_BUILD_DIR)/cargo-target

define Build/Compile
	+cd '$(PKG_BUILD_DIR)' && env $(CARGO_PKG_VARS) \
		CARGO_TARGET_DIR='$(MOLD_CARGO_TARGET_DIR)' \
		CARGO='$(CARGO)' \
		RUSTC='$(RUSTC)' \
		RUSTUP_TOOLCHAIN=none \
		ZLIB_SYS_USE_PKG_CONFIG=1 \
		CARGO_BUILD_JOBS=1 \
		'$(CARGO)' build --release $(CARGO_PKG_ARGS) --package mold-cli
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
