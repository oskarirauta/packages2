include $(TOPDIR)/rules.mk

PKG_NAME:=oh-my-zsh
PKG_VERSION:=0_git20261220
PKG_RELEASE:=1

PKG_COMMIT:=3655f0065ddc5d5c53211581de215a3d7f95ed5b

PKG_SOURCE:=$(PKG_COMMIT).tar.gz
PKG_SOURCE_URL:=https://github.com/ohmyzsh/ohmyzsh/archive
PKG_HASH:=9b09662af65becba6fb48c70ee185ad3a369d1ff681c08905eba8fa49140f14b

PKG_BUILD_DIR:=$(BUILD_DIR)/ohmyzsh-$(PKG_COMMIT)

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE.txt

include $(INCLUDE_DIR)/package.mk

define Package/$(PKG_NAME)
  SECTION:=utils
  CATEGORY:=Utilities
  SUBMENU:=ZSH extensions
  TITLE:=Delightful framework for managing zsh configurations
  URL:=https://ohmyz.sh/
  DEPENDS:=+zsh +powerline-extra-symbols
endef

define Package/$(PKG_NAME)/description
  Oh My Zsh is a delightful, open source, community-driven framework for
  managing your Zsh configuration. It comes bundled with thousands of helpful
  functions, helpers, plugins, themes, and a few things that make you shout.
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/$(PKG_NAME)/install
	$(INSTALL_DIR) $(1)/usr/share/oh-my-zsh
	$(INSTALL_DATA) ./files/functions.sh $(1)/usr/share/oh-my-zsh/
	$(INSTALL_DIR) $(1)/usr/share/oh-my-zsh/tools
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/tools/check_for_upgrade.sh $(1)/usr/share/oh-my-zsh/tools/
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/tools/shellsaver.zsh $(1)/usr/share/oh-my-zsh/tools/
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/oh-my-zsh.sh $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/cache $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/custom $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/lib $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/log $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/plugins $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/templates $(1)/usr/share/oh-my-zsh/
	$(CP) -R $(PKG_BUILD_DIR)/themes $(1)/usr/share/oh-my-zsh/
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
