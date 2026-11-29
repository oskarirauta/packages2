include $(TOPDIR)/rules.mk

PKG_NAME:=glow
PKG_VERSION:=2.1.2
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/charmbracelet/glow/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=1b933139da1d08647bf5b3f112cab9548fdc2b40c056c7fa3d84d8706de5265a

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1
PKG_BUILD_FLAGS:=no-mips16

GO_PKG:=github.com/charmbracelet/glow/v2
GO_PKG_BUILD_PKG:=$(GO_PKG)

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/glow
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=Render markdown on the CLI, with pizzazz
  DEPENDS:=$(GO_ARCH_DEPENDS)
  URL:=https://github.com/charmbracelet/glow
endef

define Package/glow/description
  Glow is a terminal based markdown reader designed from
  the ground up to bring out the beauty—and power—of the CLI.

  Use it to discover markdown files, read documentation directly on
  the command line. Glow will find local markdown files in subdirectories
  or a local Git repository.
endef

define Package/glow/install
	$(call GoPackage/Package/Install/Bin,$(PKG_INSTALL_DIR))
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/usr/bin/glow $(1)/usr/bin/
endef

$(eval $(call GoBinPackage,glow))
$(eval $(call BuildPackage,glow))
