include $(TOPDIR)/rules.mk

PKG_NAME:=bat
PKG_VERSION:=0.27.0
PKG_RELEASE:=2

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION)-vendor.tar.zst
PKG_SOURCE_URL:=@OPENWRT
PKG_HASH:=7dea20dff86b47a8505a4f68205a6b7afd1596cbe0326f1cad139e9c23c79ced

PKG_SOURCE_PROTO:=cargo-vendor-github
PKG_VENDOR_REPO:=sharkdp/bat
PKG_VENDOR_TAG:=v$(PKG_VERSION)
PKG_VENDOR_HASH:=e7da57c30a7bf3c731bbc95d0be29ef14bab9e26ef8f0871df8ccaee241678dc

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT Apache-2.0
PKG_LICENSE_FILES:=LICENSE-MIT LICENSE-APACHE

PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/rust-package.mk

define Package/bat
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=A cat clone with syntax highlighting and Git integration
  DEPENDS:=$(RUST_PKG_DEPENDS) +zlib +oniguruma
  URL:=https://github.com/sharkdp/bat
endef

define Package/bat/description
  bat is a cat clone with syntax highlighting and Git integration.
  It automatically pages output through less, shows line numbers,
  highlights the active search term, and supports many languages.
endef

define Build/Compile
	+$(CARGO_PKG_VARS) \
	RUSTONIG_SYSTEM_LIBONIG=1 \
	$(CARGO) install -v \
		--profile $(CARGO_PKG_PROFILE) \
		--root $(PKG_INSTALL_DIR) \
		--path "$(PKG_BUILD_DIR)" \
		$(if $(filter --jobserver%,$(PKG_JOBS)),,-j1) \
		$(CARGO_PKG_ARGS)
endef

define Package/bat/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/bin/bat $(1)/usr/bin/
endef

$(eval $(call RustBinPackage,bat))
$(eval $(call BuildPackage,bat))
