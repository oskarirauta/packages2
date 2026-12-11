include $(TOPDIR)/rules.mk

PKG_NAME:=delta
PKG_VERSION:=0.19.0
PKG_RELEASE:=2

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION)-vendor.tar.zst
PKG_SOURCE_URL:=@OPENWRT
PKG_HASH:=10596fceff7088bb98110f42e13f15e8f65c6e805920bfcde3d5c0f5f436b02a
PKG_SOURCE_PROTO:=cargo-vendor-github
PKG_VENDOR_REPO:=dandavison/delta
PKG_VENDOR_TAG:=$(PKG_VERSION)
PKG_VENDOR_HASH:=cb11c5fb6514f94b6bb3bb6a163ca3653bdd234fcf7aa0c71b0861e77ca44324

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/rust-package.mk

define Package/delta
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=A syntax-highlighting pager for git and diff output
  DEPENDS:=$(RUST_PKG_DEPENDS) +zlib +oniguruma
  URL:=https://github.com/dandavison/delta
endef

define Package/delta/description
  delta is a viewer for git and diff output with syntax highlighting,
  line numbers, side-by-side view, and configurable themes. It
  integrates with git as a pager and can be used standalone.
endef

define Build/Compile
	+$(CARGO_PKG_VARS) \
	RUSTONIG_SYSTEM_LIBONIG=1 \
	$(CARGO) install -v \
		--profile $(CARGO_PKG_PROFILE) \
		--root $(PKG_INSTALL_DIR) \
		--path "$(PKG_BUILD_DIR)" \
		$(if $(filter --jobserver%,$(PKG_JOBS)),,-j1) \
		$(CARGO_PKG_ARGS)
endef

define Package/delta/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/bin/delta $(1)/usr/bin/
endef

$(eval $(call RustBinPackage,delta))
$(eval $(call BuildPackage,delta))
