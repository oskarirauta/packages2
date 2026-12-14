include $(TOPDIR)/rules.mk

PKG_NAME:=codex
PKG_VERSION:=0.177.4
PKG_RELEASE:=1

ifeq ($(ARCH),aarch64)
CODEX_TRIPLE:=aarch64-unknown-linux-musl
PKG_HASH:=708fa553af00bb0ced3695b4d461517a27274aa95bb0d4431061e71f962c0f94
else
CODEX_TRIPLE:=x86_64-unknown-linux-musl
PKG_HASH:=5723c51c71532ed4b14f842a1378b1662ec893164613f639aa61a6bdb13248e9
endif
PKG_SOURCE_URL_FILE:=codex-package-$(CODEX_TRIPLE).tar.gz
PKG_SOURCE:=codex-package-$(CODEX_TRIPLE)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://releases.openai.com/codex/releases/$(PKG_VERSION)/ \
	https://github.com/openai/codex/releases/download/rust-v$(PKG_VERSION)/

PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>
PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=files/LICENSE
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk

CODEX_BINARIES:=codex codex-code-mode-host codex-exec-server
CODEX_PACKAGE_DIR:=/usr/libexec/codex

define Package/codex
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=OpenAI Codex CLI
  URL:=https://github.com/openai/codex
  DEPENDS:=@(x86_64||aarch64) @USE_MUSL +bubblewrap +ripgrep
endef

define Package/codex/description
  OpenAI's terminal coding agent and its command execution helpers,
  packaged from the official musl release.
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	$(TAR) -xzf $(DL_DIR)/$(PKG_SOURCE) -C $(PKG_BUILD_DIR) \
		codex-package.json $(addprefix bin/,$(CODEX_BINARIES))
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/codex/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_DIR) $(1)$(CODEX_PACKAGE_DIR)/bin
	$(INSTALL_BIN) $(addprefix $(PKG_BUILD_DIR)/bin/,$(CODEX_BINARIES)) \
		$(1)$(CODEX_PACKAGE_DIR)/bin/
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/codex-package.json $(1)$(CODEX_PACKAGE_DIR)/
	$(foreach bin,$(CODEX_BINARIES), \
		ln -s ../libexec/codex/bin/$(bin) $(1)/usr/bin/$(bin);)
	$(INSTALL_DIR) $(1)/usr/share/licenses/codex
	$(INSTALL_DATA) ./files/LICENSE $(1)/usr/share/licenses/codex/LICENSE
endef

$(eval $(call BuildPackage,codex))
