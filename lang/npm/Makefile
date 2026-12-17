# SPDX-License-Identifier: GPL-2.0-only

include $(TOPDIR)/rules.mk

PKG_NAME:=npm
PKG_VERSION:=12.2.3
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tgz
PKG_SOURCE_URL:=https://registry.npmjs.org/npm/-/
PKG_HASH:=fa0711dd513fa1386bbad3962a292cb813461cb57dedf07d6eb7efe76dffe897

PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)
HOST_BUILD_DIR:=$(BUILD_DIR_HOST)/$(PKG_NAME)-$(PKG_VERSION)
PKG_MAINTAINER:=OpenJS Foundation and contributors
PKG_LICENSE:=Artistic-2.0
PKG_LICENSE_FILES:=LICENSE

HOST_BUILD_DEPENDS:=node-host/host

include $(INCLUDE_DIR)/host-build.mk
include $(INCLUDE_DIR)/package.mk

# The npm registry tarball has a top-level `package/` directory.
PKG_UNPACK:=mkdir -p $(PKG_BUILD_DIR) && $(STAGING_DIR_HOST)/bin/libdeflate-gzip -dc $(DL_DIR)/$(PKG_SOURCE) | $(TAR) -C $(PKG_BUILD_DIR) -xf -
HOST_UNPACK:=mkdir -p $(HOST_BUILD_DIR) && $(STAGING_DIR_HOST)/bin/libdeflate-gzip -dc $(DL_DIR)/$(PKG_SOURCE) | $(TAR) -C $(HOST_BUILD_DIR) -xf -

define Package/npm
  SECTION:=lang
  CATEGORY:=Languages
  SUBMENU:=Node.js
  TITLE:=Node Package Manager
  URL:=https://www.npmjs.com/
  DEPENDS:=+node
endef

define Package/npm/description
  npm is the package manager for the Node.js JavaScript runtime.
endef

define Host/Configure
endef

define Host/Compile
endef

define Host/Install
	# Replace the bundled npm tree so stale nested modules cannot shadow new ones.
	rm -rf $(1)/lib/node_modules/npm
	$(INSTALL_DIR) $(1)/lib/node_modules/npm $(1)/bin
	$(CP) $(HOST_BUILD_DIR)/package/. $(1)/lib/node_modules/npm/
	$(LN) ../lib/node_modules/npm/bin/npm-cli.js $(1)/bin/npm
	$(LN) ../lib/node_modules/npm/bin/npx-cli.js $(1)/bin/npx
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/npm/install
	$(INSTALL_DIR) $(1)/usr/lib/node_modules/npm $(1)/usr/bin
	$(CP) $(PKG_BUILD_DIR)/package/. $(1)/usr/lib/node_modules/npm/
	$(LN) ../lib/node_modules/npm/bin/npm-cli.js $(1)/usr/bin/npm
	$(LN) ../lib/node_modules/npm/bin/npx-cli.js $(1)/usr/bin/npx
endef

$(eval $(call HostBuild))
$(eval $(call BuildPackage,npm))
