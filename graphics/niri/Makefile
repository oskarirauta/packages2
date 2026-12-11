include $(TOPDIR)/rules.mk

PKG_NAME:=niri
PKG_VERSION:=26.04
PKG_RELEASE:=2

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION)-vendor.tar.zst
PKG_SOURCE_URL:=@OPENWRT
PKG_HASH:=85d9125e4cf5657ad0b6949f1e23ccf16dfc73e6ac7176f4dd175d31317375b8
PKG_SOURCE_PROTO:=cargo-vendor-github
PKG_VENDOR_REPO:=niri-wm/niri
PKG_VENDOR_TAG:=v$(PKG_VERSION)
PKG_VENDOR_HASH:=134c602d8e0d53413a52d6cd58f9ce7e79a07d03288ee0a51ba1abd5db1b1ad9

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=GPL-3.0-or-later
PKG_LICENSE_FILES:=LICENSE
PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/rust-package.mk

# The embedded use case does not need systemd user services or PipeWire
# screencasting. Keep the upstream D-Bus functionality and its IPC support.
CARGO_PKG_ARGS+=--no-default-features
RUST_PKG_FEATURES:=dbus

define Package/niri
  SECTION:=utils
  CATEGORY:=Utilities
  SUBMENU:=Wayland
  TITLE:=Scrollable-tiling Wayland compositor
  URL:=https://github.com/niri-wm/niri
  DEPENDS:=$(RUST_PKG_DEPENDS) +dbus +libcairo +libdisplay-info +libdrm +libinput +libmesa +libpango +libseat +libwayland +libxkbcommon +libudev-zero +seatd
endef

define Package/niri/description
 Niri is a scrollable-tiling Wayland compositor based on Smithay. This package
 is optional and does not start a graphical session automatically.
endef

define Package/niri/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/usr/share/niri
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/bin/niri $(1)/usr/bin/niri
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/resources/default-config.kdl $(1)/usr/share/niri/default-config.kdl
endef

$(eval $(call BuildPackage,niri))
