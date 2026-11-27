include $(TOPDIR)/rules.mk

PKG_NAME:=ai-agent
PKG_VERSION:=2.4.0
PKG_RELEASE:=1

PKG_SOURCE:=AIAgent-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://github.com/oskarirauta/AIAgent/releases/download/$(PKG_VERSION)/
PKG_HASH:=158b43e1678275821d98f34f6faa3b7857bc790a3e7e4223d9a4deef977d0fd1

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
PKG_BUILD_DIR:=$(BUILD_DIR)/AIAgent-$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk

define Package/ai-agent
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=Linux CLI AI assistant
  DEPENDS:=+libcurl +libstdcpp
  URL:=https://github.com/oskarirauta/AIAgent
  MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
endef

define Package/ai-agent/description
  C++17 Linux CLI AI assistant

  a local, minimal but capable alternative to tools
  like OpenAI Codex CLI, Kimi Code, Claude Code, or OpenCode.
endef

define Build/Configure
endef

MAKE_VARS += LIBS=-lcurl
TARGET_CXXFLAGS += -I$(PKG_BUILD_DIR)/include --std=c++17

define Package/ai-agent/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/agent $(1)/usr/bin/
endef

$(eval $(call BuildPackage,ai-agent))
