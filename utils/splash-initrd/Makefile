#
# Copyright (C) 2026 Oskari Rauta
#
# This is free software, licensed under the MIT License.
#

include $(TOPDIR)/rules.mk

PKG_NAME:=splash-initrd
PKG_VERSION:=1.0.0
PKG_RELEASE:=2

PKG_LICENSE:=MIT
PKG_MAINTAINER:=Oskari Rauta <oskari.rauta@gmail.com>

# Build-time only, deliberately NOT runtime dependencies: the selected firmware
# blobs are copied out of these trees into the package, so the router never has
# to carry the full 16 MB microcode set or the 28 MB i915 firmware set in order
# to produce a 2 MB initrd.
#
# These are SOURCE package names, not binary ones — package-metadata.pl resolves
# build dependencies through %srcpackage. The i915 DMC blobs are shipped by the
# binary package i915-firmware-dmc, but they are built by linux-firmware.
PKG_BUILD_DEPENDS:=intel-microcode linux-firmware

# Follow the versions selected by OpenWrt's own firmware package recipes. These
# exact source paths also keep stale build_dir trees from being selected.
INTEL_MICROCODE_VERSION:=$(shell sed -n 's/^PKG_VERSION:=//p' $(TOPDIR)/package/firmware/intel-microcode/Makefile)
LINUX_FIRMWARE_VERSION:=$(shell sed -n 's/^PKG_VERSION:=//p' $(TOPDIR)/package/firmware/linux-firmware/Makefile)
INTEL_UCODE_SOURCE_DIR:=$(BUILD_DIR)/Intel-Linux-Processor-Microcode-Data-Files-microcode-$(INTEL_MICROCODE_VERSION)/intel-ucode
I915_FIRMWARE_SOURCE_DIR:=$(BUILD_DIR)/linux-firmware-$(LINUX_FIRMWARE_VERSION)/i915

PKG_CONFIG_DEPENDS:= \
	CONFIG_SPLASH_INITRD_UCODE_FILES \
	CONFIG_SPLASH_INITRD_DMC_SKL \
	CONFIG_SPLASH_INITRD_DMC_BXT \
	CONFIG_SPLASH_INITRD_DMC_KBL \
	CONFIG_SPLASH_INITRD_DMC_GLK \
	CONFIG_SPLASH_INITRD_DMC_ICL \
	CONFIG_SPLASH_INITRD_DMC_TGL \
	CONFIG_SPLASH_INITRD_DMC_RKL \
	CONFIG_SPLASH_INITRD_DMC_ADLS \
	CONFIG_SPLASH_INITRD_DMC_ADLP \
	CONFIG_SPLASH_INITRD_DMC_MTL \
	CONFIG_SPLASH_INITRD_DMC_WCL \
	CONFIG_SPLASH_INITRD_GUC_ADLP

include $(INCLUDE_DIR)/package.mk

define Package/splash-initrd
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=DRM bootsplash initramfs generator
  URL:=https://github.com/oskarirauta/splash-drm
  DEPENDS:=@TARGET_x86_64 +splash-drm +splash-files +blkid +iucode-tool
  MENU:=1
endef

define Package/splash-initrd/description
  Generates the initramfs that carries the splash-drm bootsplash, on the
  running system, from the running system's own binaries. Because busybox,
  blkid, the musl loader and splash-drm are taken from the live rootfs rather
  than from a vendored copy, the initrd cannot drift out of step with the
  system it boots.

  Firmware is the exception and ships with this package: the CPU microcode
  selected below is placed in the uncompressed early cpio the kernel reads
  before it unpacks anything else, and the i915 DMC blobs are needed at i915
  probe time, which happens long before any filesystem is mounted.

  If a strip binary happens to be installed, the staged copies of the shared
  libraries are stripped before they go into the image; the system's own
  libraries are never touched. This is opportunistic, not a requirement -
  binutils is deliberately not a dependency, and without it the only difference
  is a larger initrd. Set STRIP_LIBS=0 in /etc/splash-initrd.conf to skip it.

  Run splash-initrd-build after installation, and again after a sysupgrade.
endef

define Package/splash-initrd/config
	menu "Firmware to embed"
		depends on PACKAGE_splash-initrd

	config SPLASH_INITRD_UCODE_FILES
		string "Intel microcode files"
		default ""
		help
		  Space separated list of intel-ucode file names, which are simply the
		  CPU signature in hex: family-model-stepping, exactly the values in
		  /proc/cpuinfo. For example "06-8e-0c 06-a6-00".

		  List one entry per distinct stepping across every machine this initrd
		  will boot. Microcode is matched on the full signature, so blobs are
		  not interchangeable between steppings of the same model, and marketing
		  names are no guide: "Comet Lake-U" spans both 06-8e-0c and 06-a6-00.

		  splash-initrd-probe prints the right value for a given machine.

	comment "i915 DMC firmware - select every GPU generation in use"

	config SPLASH_INITRD_DMC_SKL
		bool "Skylake"
		help
		  skl_dmc_ver1_27.bin

	config SPLASH_INITRD_DMC_BXT
		bool "Broxton / Apollo Lake"
		help
		  bxt_dmc_ver1_07.bin

	config SPLASH_INITRD_DMC_KBL
		bool "Kaby Lake / Coffee Lake / Whiskey Lake / Comet Lake"
		default y
		help
		  kbl_dmc_ver1_04.bin - one blob covers this whole span, regardless of
		  GT tier.

	config SPLASH_INITRD_DMC_GLK
		bool "Gemini Lake"
		help
		  glk_dmc_ver1_04.bin

	config SPLASH_INITRD_DMC_ICL
		bool "Ice Lake"
		help
		  icl_dmc_ver1_09.bin

	config SPLASH_INITRD_DMC_TGL
		bool "Tiger Lake"
		help
		  tgl_dmc_ver2_12.bin

	config SPLASH_INITRD_DMC_RKL
		bool "Rocket Lake"
		help
		  rkl_dmc_ver2_03.bin

	config SPLASH_INITRD_DMC_ADLS
		bool "Alder Lake-S / Raptor Lake-S"
		help
		  adls_dmc_ver2_01.bin

	config SPLASH_INITRD_DMC_ADLP
		bool "Alder Lake-P / Alder Lake-N"
		help
		  adlp_dmc.bin - i915 treats Alder Lake-N as a subplatform of Alder
		  Lake-P, so N-series parts such as the N150 use this one.

	config SPLASH_INITRD_DMC_MTL
		bool "Meteor Lake"
		help
		  mtl_dmc.bin

	config SPLASH_INITRD_DMC_WCL
		bool "Wildcat Lake (display version 30.02)"
		help
		  xe3lpd_3002_dmc.bin - enable when the display driver requests
		  i915/xe3lpd_3002_dmc.bin during early boot.

	comment "GuC / HuC - only needed where the GPU does real work"

	config SPLASH_INITRD_GUC_ADLP
		bool "Alder Lake-P / Alder Lake-N GuC + HuC"
		depends on SPLASH_INITRD_DMC_ADLP
		help
		  adlp_guc_70.bin (348 kB), tgl_guc_70.bin (335 kB) and tgl_huc.bin
		  (590 kB).

		  GuC is a microcontroller inside the GPU that takes over scheduling
		  of GPU work from the driver; HuC assists video encoding. i915
		  enables both by default from Alder Lake-P/N onwards, and requests
		  them at probe time - which for a built-in i915 means from the
		  initrd, before any filesystem exists.

		  Both GuC blobs are shipped because Alder Lake-N does not use the
		  ADL-P one: the only difference between them is HWConfig support,
		  which ADL-N lacks, so i915 remaps ADL-N to the ADL-S entry and asks
		  for tgl_guc_70.bin instead (intel_uc_fw.c, IS_ALDERLAKE_P_N). The
		  HuC blob is tgl_huc.bin for both.

		  A machine that only draws a bootsplash and a console needs neither,
		  and can leave this off: the request simply fails and the driver
		  falls back. Enable it where the GPU is actually used - VA-API media
		  decode, OpenVINO compute on the render node, transcoding. Frigate
		  does all three.

		  Enabling this adds the blobs to every host's initrd. To carry them
		  on one machine only, enable it here and remove them from FW_FILES in
		  /etc/splash-initrd.conf on the hosts that do not need them - that
		  file is a conffile and is read per machine at generation time.

	endmenu
endef

define Package/splash-initrd-probe
  SECTION:=utils
  CATEGORY:=Utilities
  TITLE:=Report the firmware a machine needs in the splash initrd
  DEPENDS:=@TARGET_x86
endef

define Package/splash-initrd-probe/description
  Prints the Intel microcode file and the i915 DMC blob this machine requires,
  and ends with ready-to-paste values for the splash-initrd configuration.

  Separate from splash-initrd on purpose: it is normally installed on every
  machine to be surveyed, while the initrd itself is usually generated on one
  of them.
endef

UCODE_FILES:=$(call qstrip,$(CONFIG_SPLASH_INITRD_UCODE_FILES))

I915_FILES:= \
	$(if $(CONFIG_SPLASH_INITRD_DMC_SKL),skl_dmc_ver1_27.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_BXT),bxt_dmc_ver1_07.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_KBL),kbl_dmc_ver1_04.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_GLK),glk_dmc_ver1_04.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_ICL),icl_dmc_ver1_09.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_TGL),tgl_dmc_ver2_12.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_RKL),rkl_dmc_ver2_03.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_ADLS),adls_dmc_ver2_01.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_ADLP),adlp_dmc.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_MTL),mtl_dmc.bin) \
	$(if $(CONFIG_SPLASH_INITRD_DMC_WCL),xe3lpd_3002_dmc.bin) \
	$(if $(CONFIG_SPLASH_INITRD_GUC_ADLP),adlp_guc_70.bin tgl_guc_70.bin tgl_huc.bin)

# Include the selected upstream blobs in OpenWrt's normal prepared-stamp
# signature. A changed firmware package version/path or selected source file
# timestamp then invalidates this package's configured/built stamps.
PKG_FILE_DEPENDS += \
	$(addprefix $(INTEL_UCODE_SOURCE_DIR)/,$(UCODE_FILES)) \
	$(addprefix $(I915_FIRMWARE_SOURCE_DIR)/,$(I915_FILES))

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
endef

define Build/Configure
endef

define Build/Compile
	rm -rf $(PKG_BUILD_DIR)/firmware
	$(SHELL) ./files/collect-firmware.sh \
		"$(INTEL_UCODE_SOURCE_DIR)" "$(I915_FIRMWARE_SOURCE_DIR)" \
		"$(PKG_BUILD_DIR)/firmware" "$(UCODE_FILES)" "$(strip $(I915_FILES))"
endef

define Package/splash-initrd/conffiles
/etc/splash-initrd.conf
endef

define Package/splash-initrd/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/etc $(1)/usr/share/splash/initrd
	$(INSTALL_BIN) ./files/splash-initrd-build $(1)/usr/bin/
	$(INSTALL_BIN) ./files/init $(1)/usr/share/splash/initrd/init
	$(INSTALL_DATA) ./files/splash.json $(1)/usr/share/splash/initrd/splash.json
	$(CP) $(PKG_BUILD_DIR)/firmware $(1)/usr/share/splash/initrd/
	echo '# Written by the splash-initrd package; edit to taste.' \
		> $(1)/etc/splash-initrd.conf
	echo '# Regenerate the image with: splash-initrd-build' \
		>> $(1)/etc/splash-initrd.conf
	echo 'UCODE_FILES="$(UCODE_FILES)"' >> $(1)/etc/splash-initrd.conf
	echo 'FW_FILES="$(strip $(I915_FILES))"' >> $(1)/etc/splash-initrd.conf
	echo 'OUTPUT=/boot/initrd.img' >> $(1)/etc/splash-initrd.conf
	echo '# Strip the staged library copies when a strip binary is available.' \
		>> $(1)/etc/splash-initrd.conf
	echo '# The system libraries themselves are never touched.' \
		>> $(1)/etc/splash-initrd.conf
	echo 'STRIP_LIBS=1' >> $(1)/etc/splash-initrd.conf
endef

define Package/splash-initrd-probe/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) ./files/splash-initrd-probe $(1)/usr/bin/
endef

$(eval $(call BuildPackage,splash-initrd))
$(eval $(call BuildPackage,splash-initrd-probe))
