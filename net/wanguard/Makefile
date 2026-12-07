include $(TOPDIR)/rules.mk

PKG_NAME:=wanguard
PKG_VERSION:=0.9.7
PKG_RELEASE:=1

PKG_SOURCE_PROTO:=git
PKG_SOURCE_URL:=https://github.com/oskarirauta/wanguard.git
PKG_SOURCE_VERSION:=e2e8b1e4c185eb16436e6716b842d891639cd842
PKG_MIRROR_HASH:=1cf1e0430c4132be98916b800fe2be53ca264a68d752e5b56009b70ec2da5c16
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)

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
	$(MAKE) -C $(PKG_BUILD_DIR) CXX="STAGING_DIR=$(STAGING_DIR) $(TOOLCHAIN_DIR)/bin/$(TARGET_CROSS)g++" CXXFLAGS="$(TARGET_CXXFLAGS) -std=c++20 -pthread -Wno-unused-parameter -Wno-ignored-qualifiers" LDFLAGS="$(TARGET_LDFLAGS) -pthread" wanguardd
endef

define Package/wanguard/install
	$(INSTALL_DIR) $(1)/usr/sbin $(1)/usr/libexec $(1)/etc/init.d $(1)/etc/config $(1)/etc/uci-defaults $(1)/usr/share/rpcd/acl.d $(1)/usr/share/wanguard
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/wanguardd $(1)/usr/sbin/
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/package/files/wanguard.init $(1)/etc/init.d/wanguard
	$(INSTALL_CONF) $(PKG_BUILD_DIR)/package/files/wanguard.config $(1)/etc/config/wanguard
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/package/files/50-wanguard $(1)/etc/uci-defaults/50-wanguard
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/package/files/wanguard-config-migrate $(1)/usr/libexec/
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/package/files/95-wanguard-arp-config $(1)/etc/uci-defaults/
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/package/files/wanguard-acl.json $(1)/usr/share/rpcd/acl.d/wanguard.json
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/package/files/wanguard.config $(1)/usr/share/wanguard/wanguard.config.example
endef

$(eval $(call BuildPackage,wanguard))
