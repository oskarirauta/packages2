include $(TOPDIR)/rules.mk

PKG_NAME:=crush
PKG_VERSION:=0.81.0
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/charmbracelet/crush/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=966159344cb38983fd4903efd1d079fe2b91fb5cc0f56579781c736d1a399581

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=FSL-1.1-MIT
PKG_LICENSE_FILES:=LICENSE.md

PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1

GO_PKG:=github.com/charmbracelet/crush

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/crush
  SECTION:=devel
  CATEGORY:=Development
  TITLE:=Glamourous agentic coding for all
  DEPENDS:=$(GO_ARCH_DEPENDS)
  URL:=https://github.com/charmbracelet/crush
endef

define Package/crush/description
 Your new coding bestie, now available in your favourite terminal.
 Your tools, your code, and your workflows, wired into your LLM of choice.
endef

define Build/Prepare
	$(call Build/Prepare/Default)
	rm -rf $(PKG_BUILD_DIR)/internal/cmd/clientserverrace
endef

define Package/crush/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/.go_work/build/bin/crush $(1)/usr/bin
endef

$(eval $(call GoBinPackage,crush))
$(eval $(call BuildPackage,crush))
