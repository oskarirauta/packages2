include $(TOPDIR)/rules.mk

PKG_NAME:=skopeo
PKG_VERSION:=1.25.2
PKG_RELEASE:=1

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/containers/skopeo/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=d2ebe154195934908e2dd8d992bfda5dc554e1f5d8586c49b6a931fd69563d24

PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>

PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/skopeo
  SECTION:=net
  CATEGORY:=Network
  TITLE:=command line utility that performs various operations on container images
  URL:=https://github.com/containers/skopeo
  DEPENDS:=$(GO_ARCH_DEPENDS) +libgpgme +libsqlite3
endef

define Package/skopeo/description
  Work with remote images registries - retrieving information, images, signing content
endef

MAKE_VARS += \
	GO="$(STAGING_DIR_HOSTPKG)/lib/go-$(GO_HOST_VERSION)/bin/go" \
	GOOS="$(GO_OS)" \
	GOARCH="$(GO_ARCH)" \
	GOENV=off \
	GOTOOLCHAIN=local \
	GOCACHE="$(GO_BUILD_CACHE_DIR)" \
	GOMODCACHE="$(GO_MOD_CACHE_DIR)" \
	GOFLAGS="-buildvcs=false" \
	DISABLE_DOCS=1 \
	PKG_CONFIG="$(STAGING_DIR_HOST)/bin/pkg-config" \
	PKG_CONFIG_PATH="$(STAGING_DIR)/usr/lib/pkgconfig" \
	STAGING_PREFIX="$(STAGING_DIR)/usr" \
	CGO_CFLAGS="$(TARGET_CFLAGS) -I$(STAGING_DIR)/usr/include" \
	CGO_LDFLAGS="$(TARGET_LDFLAGS) -L$(STAGING_DIR)/usr/lib"

MAKE_ARGS += bin/skopeo

define Package/skopeo/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/bin/skopeo $(1)/usr/bin/
endef

$(eval $(call BuildPackage,skopeo))
