include $(TOPDIR)/rules.mk

PKG_NAME:=mcat
PKG_VERSION:=1.0.0
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://github.com/oskarirauta/$(PKG_NAME)/releases/download/$(PKG_VERSION)/
PKG_HASH:=f98970e571bd85eee72e6d81a29ba919c76a48e09ea7ce2979f7bb40d61b44c6

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

include $(INCLUDE_DIR)/package.mk

define Package/mcat
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=Markup-aware cat
  DEPENDS:=+libstdcpp
  URL:=https://github.com/oskarirauta/mcat
  MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
  CONFLICTS:=mtools
endef

define Package/mcat/description
  mcat prints files like cat, but with syntax colours,
  binary detection and a built-in browser (pager) for
  long files - so colours survive paging, which more/less
  don't handle well out of the box.
endef

define Build/Configure
endef

TARGET_CXXFLAGS += -I$(PKG_BUILD_DIR)/include --std=c++17

define Package/mcat/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/mcat $(1)/usr/bin/
endef

$(eval $(call BuildPackage,mcat))
