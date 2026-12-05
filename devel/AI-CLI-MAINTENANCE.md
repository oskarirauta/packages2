# INTREPID AI CLI packages

Status checked 2026-12-05. These are optional packages; this update did not
change the active image selection or `intrepid_config`.

| Package | Version | Source / packaging | APK size | Installed payload |
| --- | --- | --- | ---: | ---: |
| `kimi-code` | 2.9.0-r1 | Moonshot CLI x64 release; extracted SEA injected into matching musl Node | 66,298,877 B | 202,847,024 B |
| `claude-code` | 2.1.332-r1 | Anthropic linux-x64-musl npm artifact at the official `stable` dist-tag; standalone binary, no target Node | 174,628,174 B | 386,789,376 B |
| `codex` | 0.174.0-r1 | OpenAI x86_64 musl release archive; standalone binary plus Apache-2.0 license | 115,814,025 B | 292,079,710 B |

Sizes are measured from the built signed APK files and the final post-processed
`ipkg-x86_64` payloads (Codex binary plus its license). They exclude shared
runtime packages. The APK SHA256 values are in `bin/packages/x86_64/sha256sums`;
`make package/index` includes all three versions in the packages2 index.
APK signature verification passed with the buildroot's trusted keys.

## Packaging decisions

* Kimi's upstream archive contains a glibc Node SEA executable. The existing
  size/compatibility path is retained: extract its SEA blob using the stdlib
  Python parser, fetch the matching x64/arm64 musl Node runtime, and inject the
  blob with `postject`. `postject` is now version-pinned to 1.0.0-alpha.6.
  The resulting single executable avoids shipping the glibc binary and a
  separate target Node package. The fetched musl Node archive is checked against
  the upstream SHASUMS256 file; that checksum list is fetched during the build,
  so pinning that auxiliary artifact is a remaining reproducibility improvement.
* Claude uses Anthropic's platform-specific musl binary directly. It does not
  install the generic JavaScript package, Node, other platform binaries, or
  development sources. `patchelf` adjusts the musl loader dependency to the
  name used by this target. The upstream binary has no `.debug*` sections, so
  no additional strip step or feature removal was useful.
* The earlier Codex recipe was not recoverable. Searches covered active feed
  paths and Git histories/reflogs, available unreachable objects, retained
  bundles/backups, APKs, source archives and the pre-cleanup build-tree
  inventory. No evidence established when or why it disappeared; the history
  loss is not reconstructed or represented as an original commit. This recipe
  is a new local implementation using OpenAI's official, architecture-specific
  musl release archive and the release's Apache-2.0 license. It ships only the
  selected target binary and license, with no npm tree or Node runtime. The
  upstream binary still exposes its `codex update` subcommand; use APK to
  manage package upgrades. The package remains optional and was not selected
  in `.config`.
* No Muse Code package is shipped. The official launcher downloads a large,
  versioned executable at runtime and updates itself outside APK. The current
  Meta Model API terms restrict redistribution and making Downloadable
  Materials available to third parties; no separate redistribution permission
  was supplied. A launcher-only APK would not be a reproducible application
  package and would preserve the APK-bypassing updater. See the [Meta Model API
  Terms](https://dev.meta.ai/legal/terms-of-service) and [Muse Code
  documentation](https://dev.meta.ai/docs/muse-code).

## Verification

On 2026-12-05, normal targeted OpenWrt package builds succeeded for Kimi,
Claude Code and Codex. Claude's registry `stable` dist-tag was 2.1.332 (the
newer 2.1.337 was on `latest`/`next`), so 2.1.332 was selected for the stable
package. The resulting APKs verify with `apk verify`; the packages2 generated
index lists `kimi-code 2.9.0-r1`, `claude-code 2.1.332-r1` and
`codex 0.174.0-r1`. In the x86_64 musl target root, each command returned
success for `--version` and `--help`. Tests did not log in, contact an AI API,
or use service credentials.

Historical size comparison, where the previous artifact was still measurable:

| Package | Earlier artifact | Current artifact | Change |
| --- | ---: | ---: | ---: |
| Kimi | 0.18.0-r1: APK 51,301,976 B; installed payload 158,357,744 B | 2.9.0-r1: 66,298,877 B; 202,847,024 B | +14,996,901 B APK; +44,489,280 B installed |
| Claude Code | 2.1.220-r1: APK 82,055,019 B; installed payload 269,598,720 B | 2.1.332-r1: 174,628,174 B; 386,789,376 B | +92,573,155 B APK; +117,190,656 B installed |
| Codex | No prior package artifact found | 0.174.0-r1: 115,814,025 B; 292,079,710 B | New package |

The increased Kimi and Claude sizes reflect larger new upstream artifacts; the
existing platform selection and runtime minimization are retained. The older
versions' retained build trees were used for size comparison; the new package
builds replaced their older APKs in the package output directory.

## Updating

For each release, update the upstream version and source hash in its Makefile,
then run the package's normal `download`, `compile`, and package-index targets.
For Kimi, also check the Node version embedded in the SEA, ensure a matching
musl Node release exists for every supported architecture, and verify its
SHASUMS256 entry. Never run upstream install scripts on the build host. Keep
these applications optional; an APK update is an explicit package operation.
Codex's application-level `update` command remains upstream behavior and is
not intercepted by this packaging recipe.

## First-party packages — AI-Agent and uxcd

On 2026-12-05, the packages2 recipes were advanced to the published upstream
releases AI-Agent 2.5.0 and uxcd 3.6.5. The release archives were fetched by
the normal OpenWrt download target and their pinned SHA256 values matched.
Only version, source hash and the normal new-version release number were
changed; no application source, dependency list, or build procedure required
adaptation.

Declared runtime dependencies are unchanged: AI-Agent needs `libcurl` and
`libstdcpp`; uxcd needs `libubox`, `libubus`, `libblobmsg-json`, `libstdcpp`,
`libcurl`, `zlib`, `libzstd`, `liblzma`, `ca-bundle`, and `cntrinit`; and
`luci-app-uxcd` needs `luci-base` and `uxcd`. These package providers are
available in the active x86_64 package set, including the current `libubus`
ABI provider.

| Package | Version | Source archive SHA256 | APK size | Installed payload |
| --- | --- | --- | ---: | ---: |
| `ai-agent` | 2.5.0-r1 | `cbc06080a4e677ad34d985c0f81ead524d0a1518017802937eb6aec5b4b3dcd3` | 735,942 B | 2,027,128 B |
| `uxcd` | 3.6.5-r1 | `5ace5a0659dbb4e9981cf40fb51f7a9a560fca6857473d12cc890540b2db73e2` | 862,094 B | 2,521,490 B |
| `luci-app-uxcd` | 3.6.5-r1 | same uxcd release archive | 42,913 B | 146,896 B |

The uxcd release also produced `cntrinit`, `docker2uxcd`, `luci-proto-netns`,
`uxcd-console`, `uxcd-examples`, and `uxcd-metrics` APKs; their respective
APK / installed payload sizes were 28,956 / 355,424 B, 200,212 / 576,992 B,
2,417 / 4,069 B, 1,393 / 278 B, 5,132 / 8,886 B, and 1,704 / 1,041 B.
These are separate packages and are not all part of the default rootfs.

Normal targeted builds completed with exit status 0. `apk verify` accepted all
nine generated AI-Agent/uxcd-family APKs. `make package/index` completed with
exit status 0; `index.json` lists `ai-agent 2.5.0-r1` and the uxcd family at
`3.6.5-r1`, and the repository `sha256sums` file contains the generated APK
digests. On the staged x86_64 musl root, `agent --version/--help`, `uxcd
--version/--help`, `uxc --version/--help`, and `uxe --version` succeeded.
`uxe -h smoke-container` printed help and returned zero without contacting a
daemon. The no-argument-style `uxe --help` also prints its usage but returns
status 2 because its CLI treats the missing container operand as a usage
error. No AI credentials, API calls, containers, or host services were used.

The active `.config` selects `ai-agent=m`; it is not in the accepted image's
rootfs manifest. `uxcd=y`, `luci-app-uxcd=y`, `uxcd-console=y`, and
`uxcd-examples=y` are selected; `uxcd-metrics=m` is optional. The preserved
6.18.66 image still contains uxcd and luci-app-uxcd 3.6.2-r1 (and the 3.6.2
console/examples packages). Thus this package-only update does not change the
image: a later approved image build is needed for the selected uxcd packages
to reach rootfs. `intrepid_config` and the accepted image artifacts were not
changed.
