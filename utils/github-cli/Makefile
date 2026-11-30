include $(TOPDIR)/rules.mk

PKG_NAME:=github-cli
PKG_VERSION:=2.106.0
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/cli/cli/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=ffbaa7f4ba49ca7755ad29c4c92ae28046a969c47476a2218e3ae30183f81346

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1
PKG_BUILD_FLAGS:=no-mips16
PKG_BUILD_DIR:=$(BUILD_DIR)/cli-$(PKG_VERSION)

GO_PKG:=github.com/cli/cli/v2
GO_PKG_BUILD_PKG:=$(GO_PKG)/cmd/gh
GO_PKG_LDFLAGS_X:=$(GO_PKG)/internal/build.Version=$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/github-cli
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=GitHub's official command line tool (gh)
  DEPENDS:=$(GO_ARCH_DEPENDS) +ca-bundle
  URL:=https://cli.github.com
endef

define Package/github-cli/description
  gh is GitHub on the command line. It brings pull requests, issues
  and other GitHub concepts to the terminal next to where you are
  already working with git and your code.
endef

define Package/github-cli/install
	$(call GoPackage/Package/Install/Bin,$(PKG_INSTALL_DIR))
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/usr/bin/gh $(1)/usr/bin/
endef

$(eval $(call GoBinPackage,github-cli))
$(eval $(call BuildPackage,github-cli))
