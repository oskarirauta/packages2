include $(TOPDIR)/rules.mk

PKG_NAME:=lsd
PKG_VERSION:=1.2.0
PKG_RELEASE:=2

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION)-vendor.tar.zst
PKG_SOURCE_URL:=@OPENWRT
PKG_HASH:=fbb4dca5a0d426494ecb0e2515573ded70d11ec3d4b3845b9aad2b221133a718
PKG_SOURCE_PROTO:=cargo-vendor-github
PKG_VENDOR_REPO:=lsd-rs/lsd
PKG_VENDOR_TAG:=v$(PKG_VERSION)
PKG_VENDOR_HASH:=dae8d43087686a4a1de0584922608e9cbab00727d0f72e4aa487860a9cbfeefa

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=LICENSE

PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/rust-package.mk

define Package/lsd
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=LSDeluxe
  DEPENDS:=$(RUST_PKG_DEPENDS) +zlib
  URL:=https://github.com/lsd-rs/lsd
endef

define Package/lsd/description
 This project is a rewrite of GNU ls with lots of added features like colors, icons, tree-view, more formatting 
 options etc. The project is heavily inspired by the super colorls project.
endef

define Package/lsd/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/bin/lsd $(1)/usr/bin
endef

$(eval $(call RustBinPackage,lsd))
$(eval $(call BuildPackage,lsd))
