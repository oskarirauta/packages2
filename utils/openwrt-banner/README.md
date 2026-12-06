# openwrt-banner package maintenance

The package tracks the upstream 1.3.2 release archive and carries
`patches/100-optional-variant-label.patch`. The patch adds an opt-in generic
`--variant <text>` label; the unmodified invocation retains byte-identical
output. INTREPID's login profile passes only the validated current value from
its existing `boot_variant` shell helper (`recovery`, `upgrade`, or `sysroot`).
The public program has no boot-variant lookup or INTREPID infrastructure
knowledge.

Build and test the package from the Buildroot root:

```sh
make package/feeds/packages2/openwrt-banner/compile V=s
make package/index V=s
python3 feeds/packages2/utils/openwrt-banner/tests/test-variant.py \
  build_dir/target-x86_64_musl/openwrt-banner-1.3.2/banner \
  /path/to/unmodified-upstream-1.3.2-banner
```

The second test argument is optional, but when supplied it checks every
logo/subtitle combination against the pristine binary. The matrix also checks
custom logo files, output height, malformed/control input and the 32-column
limit. Buildroot uses the normal package signing key and index-generation
mechanism.
