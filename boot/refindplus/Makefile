#
# This is free software, licensed under the GNU General Public License v2.
# See /LICENSE for more information.
#

include $(TOPDIR)/rules.mk

PKG_NAME:=refindplus
PKG_VERSION:=0.14.2~af
PKG_RELEASE:=1

REFINDPLUS_RELEASE:=0.14.2.AF
PKG_SOURCE:=x64-RefindPlus_001402-AF.zip
PKG_SOURCE_URL:=https://github.com/RefindPlusRepo/RefindPlus/releases/download/v$(REFINDPLUS_RELEASE)
PKG_HASH:=8e3aae2fd622e5f5632ef57f6cf8b692c14d278416c936da535779d2e4133434
PKG_BUILD_DIR:=$(BUILD_DIR)/x64-RefindPlus_001402-AF

PKG_LICENSE:=GPL-3.0-only
PKG_LICENSE_FILES:=LICENSE.txt
PKG_BUILD_PARALLEL:=1
PKG_INSTALL:=0

PKG_CONFIG_DEPENDS := \
	CONFIG_REFINDPLUS_RELEASE \
	CONFIG_REFINDPLUS_DEBUG

include $(INCLUDE_DIR)/package.mk

define Package/refindplus/config
  source "$(SOURCE)/Config.in"
endef

define Package/refindplus
  SECTION:=boot
  CATEGORY:=Boot Loaders
  TITLE:=A variant of the rEFInd boot manager
  DEPENDS:=@TARGET_x86_64
  URL:=https://github.com/RefindPlusRepo/RefindPlus
endef

define Package/refindplus/description
  RefindPlus is an enhanced rEFInd UEFI boot manager. This package provides
  the upstream prebuilt x86_64 EFI binary, filesystem drivers, tools and icons.
  It does not install or modify the EFI System Partition.
endef

define Build/Configure
endef

define Build/Compile
endef

define Build/Install
endef

define Package/refindplus/install
	$(INSTALL_DIR) \
		$(1)/usr/share/refindplus \
		$(1)/usr/share/refindplus/drivers_x64 \
		$(1)/usr/share/refindplus/tools_x64 \
		$(1)/usr/share/refindplus/icons \
		$(1)/usr/share/doc/refindplus \
		$(1)/usr/share/doc/refindplus/licenses

	$(INSTALL_BIN) $(PKG_BUILD_DIR)/x64_RefindPlus_$(if $(CONFIG_REFINDPLUS_DEBUG),DBG,REL).efi $(1)/usr/share/refindplus/refindplus_x64.efi
	find $(PKG_BUILD_DIR)/OtherBinaries/Drivers -maxdepth 1 -type f -name '*.efi' ! -name 'x64_hfs.efi' -exec $(INSTALL_BIN) {} $(1)/usr/share/refindplus/drivers_x64/ \;
	find $(PKG_BUILD_DIR)/OtherBinaries/Tools -maxdepth 1 -type f -name '*.efi' -exec $(INSTALL_BIN) {} $(1)/usr/share/refindplus/tools_x64/ \;

	$(INSTALL_DATA) ./files/refind.conf $(1)/usr/share/refindplus/refind.conf-sample
	$(INSTALL_DATA) ./files/refind_linux.conf $(1)/usr/share/refindplus/
	find $(PKG_BUILD_DIR)/OtherMisc/icons -maxdepth 1 -type f -name '*.png' ! -name 'func_csr_rotate.png' ! -name 'os_hwtest.png' ! -name 'os_mac.png' ! -name 'os_opencore.png' ! -name 'tool_apple_rescue.png' -exec $(INSTALL_DATA) {} $(1)/usr/share/refindplus/icons/ \;
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/OtherMisc/icons/README $(1)/usr/share/doc/refindplus/
	find $(PKG_BUILD_DIR)/OtherMisc/icons/licenses -maxdepth 1 -type f -exec $(INSTALL_DATA) {} $(1)/usr/share/doc/refindplus/licenses/ \;
endef

$(eval $(call BuildPackage,refindplus))
