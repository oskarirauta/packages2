include $(TOPDIR)/rules.mk

PKG_NAME:=codex
PKG_VERSION:=0.174.0
PKG_RELEASE:=1

ifeq ($(ARCH),aarch64)
CODEX_TRIPLE:=aarch64-unknown-linux-musl
PKG_SOURCE_URL_FILE:=codex-aarch64-unknown-linux-musl.tar.gz
PKG_HASH:=0e9d1672dababe7ff0acdb78126d44faefaba7481805e7f1adad6f96e371275f
else
CODEX_TRIPLE:=x86_64-unknown-linux-musl
PKG_SOURCE_URL_FILE:=codex-x86_64-unknown-linux-musl.tar.gz
PKG_HASH:=f724403204e9c42ce4d4f7d4a3de15b1d7aadb267cd0dd86e1f8d6e6da54aca1
endif
PKG_SOURCE:=codex-$(CODEX_TRIPLE)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://github.com/openai/codex/releases/download/rust-v$(PKG_VERSION)/

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=files/LICENSE
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk

define Package/codex
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=OpenAI Codex CLI
  URL:=https://github.com/openai/codex
  DEPENDS:=@(x86_64||aarch64)
endef

define Package/codex/description
  OpenAI's terminal coding agent, packaged from its official x86_64 musl
  release binary. The APK-managed release does not self-install or update.
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	$(TAR) -xzf $(DL_DIR)/$(PKG_SOURCE) -C $(PKG_BUILD_DIR)
	mv $(PKG_BUILD_DIR)/codex-$(CODEX_TRIPLE) $(PKG_BUILD_DIR)/codex
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/codex/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/codex $(1)/usr/bin/codex
	$(INSTALL_DIR) $(1)/usr/share/licenses/codex
	$(INSTALL_DATA) ./files/LICENSE $(1)/usr/share/licenses/codex/LICENSE
endef

$(eval $(call BuildPackage,codex))
