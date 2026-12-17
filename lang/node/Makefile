# SPDX-License-Identifier: GPL-2.0-only

include $(TOPDIR)/rules.mk

PKG_NAME:=node
PKG_VERSION:=22.23.4
PKG_RELEASE:=1
NODE_MODULE_VERSION:=127

PKG_SOURCE:=$(PKG_NAME)-v$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://nodejs.org/dist/v$(PKG_VERSION)
PKG_HASH:=4dd79de8cdc85d65cb32f48a75aee1067bf00bf94b96ecc8e4c2f82f6f0272c2

PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-v$(PKG_VERSION)
PKG_MAINTAINER:=Hirokazu MORIKAWA <morikw2@gmail.com>, Adrian Panella <ianchi74@outlook.com>
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
PKG_CPE_ID:=cpe:/a:nodejs:node.js

PKG_BUILD_DEPENDS:=node-host/host python3/host python-setuptools/host
PKG_BUILD_PARALLEL:=1
PKG_INSTALL:=1
PKG_ASLR_PIE:=0

include $(INCLUDE_DIR)/package.mk

NODEJS_CPU:=$(subst aarch64,arm64,$(subst x86_64,x64,$(subst i386,ia32,$(ARCH))))

define Package/node
  SECTION:=lang
  CATEGORY:=Languages
  SUBMENU:=Node.js
  TITLE:=Node.js JavaScript runtime
  URL:=https://nodejs.org/
  ABI_VERSION:=$(NODE_MODULE_VERSION)
  DEPENDS:=@HAS_FPU @(x86_64||aarch64||arm||i386||riscv64) +libstdcpp +libopenssl +zlib +libnghttp2 +libcares +libatomic
endef

define Package/node/description
  Node.js is a JavaScript runtime built on Chrome's V8 JavaScript engine.
  This package is cross-compiled for the selected INTREPID target.
endef

CONFIGURE_VARS:= \
	CC="$(TARGET_CC) $(TARGET_CFLAGS)" \
	CXX="$(TARGET_CXX) $(TARGET_CXXFLAGS)" \
	CC_host="$(HOSTCC)" \
	CXX_host="$(HOSTCXX)"

CONFIGURE_ARGS:= \
	--dest-cpu=$(NODEJS_CPU) \
	--dest-os=linux \
	--cross-compiling \
	--shared-zlib \
	--shared-openssl \
	--shared-nghttp2 \
	--shared-cares \
	--with-intl=small-icu \
	--without-npm \
	--without-corepack \
	--prefix=/usr

MAKE_VARS+= \
	DESTCPU=$(NODEJS_CPU) \
	CFLAGS_host="-iquote$(PKG_BUILD_DIR)/deps/uv/src -iquote$(PKG_BUILD_DIR)/deps/uv/include" \
	CXXFLAGS_host="-iquote$(PKG_BUILD_DIR)/deps/uv/src -iquote$(PKG_BUILD_DIR)/deps/uv/include -iquote$(PKG_BUILD_DIR)/deps/v8/third_party/abseil-cpp" \
	NO_LOAD='cctest.target.mk embedtest.target.mk node_mksnapshot.target.mk overlapped-checker.target.mk mkcodecache.target.mk tools/v8_gypfiles/torque_base.target.mk tools/v8_gypfiles/v8_init.target.mk'

define Package/node/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_INSTALL_DIR)/usr/bin/node $(1)/usr/bin/node
endef

$(eval $(call BuildPackage,node))
