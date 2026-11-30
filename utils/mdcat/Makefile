include $(TOPDIR)/rules.mk

PKG_NAME:=mdcat
PKG_VERSION:=2.10.1
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://github.com/BIRSAx2/mdcat/archive/refs/tags/
PKG_HASH:=e3cc1cdd24e793b7bc7a1322467f935a48662ffd8a2aa5a65bdc0c6df5c9b970

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MPL-2.0
PKG_LICENSE_FILES:=LICENSE

PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_NAME)-$(PKG_VERSION)
PKG_BUILD_DEPENDS:=rust/host
PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/rust/rust-package.mk

define Package/mdcat
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=cat for markdown
  DEPENDS:=$(RUST_ARCH_DEPENDS) +libcurl
  URL:=https://github.com/BIRSAx2/mdcat
endef

define Package/mdcat/description
  Fancy cat for Markdown
endef

define Build/Compile
	+$(CARGO_PKG_VARS) \
	cargo install -v \
		--profile $(CARGO_PKG_PROFILE) \
		--root $(PKG_INSTALL_DIR) \
		--path "$(PKG_BUILD_DIR)" \
		$(if $(filter --jobserver%,$(PKG_JOBS)),,-j1) \
		$(CARGO_PKG_ARGS)
endef

define Package/mdcat/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/bin/mdcat $(1)/usr/bin/
endef

$(eval $(call RustBinPackage,mdcat))
$(eval $(call BuildPackage,mdcat))
