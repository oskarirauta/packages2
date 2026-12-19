include $(TOPDIR)/rules.mk

PKG_BUILD_DEPENDS += luci-base/host
PKG_CONFIG_DEPENDS += CONFIG_LUCI_JSMIN

PKG_NAME:=wanguard
PKG_VERSION:=0.9.20
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://github.com/oskarirauta/$(PKG_NAME)/releases/download/$(PKG_VERSION)
PKG_HASH:=75fe11cab48c829b483776dff4f02006f84082ad22806b1fd9fbeca8154fc910

#PKG_SOURCE_PROTO:=git
#PKG_SOURCE_URL:=https://github.com/oskarirauta/wanguard.git
#PKG_SOURCE_VERSION:=c8c0a448ba81f3e87d63cf2317bfc4d31644d48c
#PKG_MIRROR_HASH:=skip
#PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

include $(INCLUDE_DIR)/package.mk

define Package/wanguard
  SECTION:=net
  CATEGORY:=Network
  TITLE:=WAN connection monitor with bounded recovery
  URL:=https://github.com/oskarirauta/wanguard
  DEPENDS:=+libubus +libubox +libblobmsg-json +libstdcpp
endef

define Package/wanguard/description
 C++ WAN monitoring daemon, ubus API, UCI configuration and optional recovery.
endef

define Package/luci-app-wanguard
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=Wanguard WAN Monitor
  DEPENDS:=+luci-base +wanguard
  PKGARCH:=all
endef

define Package/luci-app-wanguard/description
 LuCI interface for the Wanguard WAN monitor.
endef

define Package/wanguard/conffiles
/etc/config/wanguard
endef

define Package/wanguard/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
/usr/libexec/wanguard-config-migrate || exit 1
exit 0
endef

define Build/Compile
	$(MAKE) -C $(PKG_BUILD_DIR) CXX="$(TARGET_CXX)" CXXFLAGS="$(TARGET_CXXFLAGS) -std=c++20 -pthread -Wno-unused-parameter -Wno-ignored-qualifiers" LDFLAGS="$(TARGET_LDFLAGS) -pthread" wanguard
endef

define Package/wanguard/install
	$(INSTALL_DIR) $(1)/usr/sbin $(1)/usr/libexec $(1)/etc/init.d $(1)/etc/config $(1)/etc/uci-defaults $(1)/usr/share/rpcd/acl.d $(1)/usr/share/wanguard
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/wanguard $(1)/usr/sbin/
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/package/files/wanguard.init $(1)/etc/init.d/wanguard
	$(INSTALL_CONF) $(PKG_BUILD_DIR)/package/files/wanguard.config $(1)/etc/config/wanguard
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/package/files/50-wanguard $(1)/etc/uci-defaults/50-wanguard
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/package/files/wanguard-config-migrate $(1)/usr/libexec/
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/package/files/95-wanguard-arp-config $(1)/etc/uci-defaults/
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/package/files/wanguard-acl.json $(1)/usr/share/rpcd/acl.d/wanguard.json
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/package/files/wanguard.config $(1)/usr/share/wanguard/wanguard.config.example
endef

define Package/luci-app-wanguard/install
	$(INSTALL_DIR) $(1)/www $(1)/usr/share/luci/menu.d $(1)/usr/share/rpcd/acl.d
	$(CP) $(PKG_BUILD_DIR)/luci/htdocs/. $(1)/www/
	$(CP) $(PKG_BUILD_DIR)/luci/root/. $(1)/
	$(if $(CONFIG_LUCI_JSMIN),$(FIND) $(1)/www -type f -name '*.js' | while read src; do if jsmin < "$$$$src" > "$$$$src.o"; then mv "$$$$src.o" "$$$$src"; else rm -f "$$$$src.o"; fi; done;,true)
endef

$(eval $(call BuildPackage,wanguard))
$(eval $(call BuildPackage,luci-app-wanguard))
