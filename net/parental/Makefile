include $(TOPDIR)/rules.mk

PKG_NAME:=parental
PKG_VERSION:=0.1.0
PKG_RELEASE:=1

include $(INCLUDE_DIR)/package.mk

define Package/parental
  SECTION:=net
  CATEGORY:=Network
  TITLE:=DNS-based parental controls
  DEPENDS:=+dnsmasq +rpcd-mod-ucode +ucode +ucode-mod-fs +ucode-mod-uci +ucode-mod-ubus +ucode-mod-resolv
  PKGARCH:=all
endef

define Package/parental/description
  DNS-based service blocking and YouTube Restricted Mode with ubus and CLI controls.
endef

define Package/parental/conffiles
/etc/config/parental
endef

define Package/luci-app-parental
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=LuCI interface for parental controls
  DEPENDS:=+luci-base +parental
  PKGARCH:=all
endef

define Package/luci-app-parental/description
  Manage parental DNS controls and edit service domain lists in LuCI.
endef

define Build/Compile
endef

define Package/parental/install
	$(INSTALL_DIR) $(1)/etc/config $(1)/etc/init.d $(1)/usr/bin
	$(INSTALL_DIR) $(1)/usr/share/ucode $(1)/usr/share/rpcd/ucode
	$(INSTALL_CONF) ./files/parental.config $(1)/etc/config/parental
	$(INSTALL_BIN) ./files/parental.init $(1)/etc/init.d/parental
	$(INSTALL_BIN) ./files/parentalctl $(1)/usr/bin/parentalctl
	$(INSTALL_DATA) ./files/parental.uc $(1)/usr/share/ucode/parental.uc
	$(INSTALL_DATA) ./files/parental-rpcd.uc $(1)/usr/share/rpcd/ucode/parental.uc
endef

define Package/luci-app-parental/install
	$(INSTALL_DIR) $(1)/www/luci-static/resources/view/parental
	$(INSTALL_DIR) $(1)/usr/share/luci/menu.d $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./luci/www/luci-static/resources/view/parental/overview.js $(1)/www/luci-static/resources/view/parental/
	$(INSTALL_DATA) ./luci/www/luci-static/resources/view/parental/editor.js $(1)/www/luci-static/resources/view/parental/
	$(INSTALL_DATA) ./luci/usr/share/luci/menu.d/luci-app-parental.json $(1)/usr/share/luci/menu.d/
	$(INSTALL_DATA) ./luci/usr/share/rpcd/acl.d/luci-app-parental.json $(1)/usr/share/rpcd/acl.d/
endef

$(eval $(call BuildPackage,parental))
$(eval $(call BuildPackage,luci-app-parental))
