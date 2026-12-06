# INTREPID Wanguard extensions

Wanguard 0.9.6 includes the ARP keepalive, ARP diagnostics, periodicity
analysis, and the network-view improvements that were previously carried as
INTREPID changes. The separately maintained LuCI package provides those views
alongside the daemon and carries the matching ARP status summary row. INTREPID
still carries package integration for safe migration of existing UCI
configurations. These changes are intentionally optional and do not change WAN
recovery policy.

## ARP keepalive

`/etc/config/wanguard` now has an `arp_keepalive` section. `mode` defaults to
`disabled`; `automatic` enables it only after a conclusive
`gateway_unreachable` diagnosis, and `always` keeps it active whenever the
configured WAN has an Ethernet IPv4 default gateway. Automatic mode holds the
mechanism for 1800 seconds after the most recent qualifying outage by default;
new qualifying outages extend that deadline. PPP and other non-Ethernet WANs
are reported as not applicable.

The daemon sends ordinary Ethernet/IPv4 ARP requests on the netifd layer-3
device, using its configured IPv4 and hardware address. A known neighbor MAC
is used for unicast; otherwise the request is broadcast. It does not send
gratuitous ARP, alter routes or the kernel neighbor table, restart interfaces,
or renew DHCP. ARP replies demonstrate only local gateway L2 reachability and
never by themselves classify internet service as available.

The service already runs as root, so AF_PACKET uses its existing privilege
model; no additional package or capability grant is introduced. Logging is
written asynchronously by a bounded worker queue, keeping file operations out
of the probe/event loop. The queue is capped at 256 records and 1 MiB. File
rotation retains the current and one previous segment, each bounded so their
combined configured size is at most 1 MiB. The default path is
`/tmp/wanguard-arp.log` (RAM-backed on INTREPID); allowed configured paths are
under `/tmp` or `/var/log`. The default log level is `anomalies`; `off` retains
only in-memory counters, while `full` records each completed request including
timeout/error outcomes. Queue overflow is counted in `status.arp_keepalive`.
The LuCI ARP tab displays counters and incidents and offers copy/export of the
retained records. The returned history is bounded by the configured log cap.

Example settings (keep disabled unless explicitly wanted):

```uci
config arp_keepalive 'keepalive'
        option mode 'automatic'
        option interval '5'
        option automatic_hold '1800'
        option log_level 'anomalies'
        option log_path '/tmp/wanguard-arp.log'
        option log_max_bytes '262144'
        option slow_threshold_ms '250'
```

`interval` accepts 1–3600 seconds. `automatic_hold` accepts 60–86400 seconds.
The ARP diagnostic log level is independent of the general Recent events
history; successful probes are not added to that general event stream.

## Incident periodicity and LuCI history

Periodicity now uses one sample for the start of each contiguous, conclusive
diagnostic connectivity outage. Repeated failed checks, lifecycle threshold
events, diagnosis-change notifications and heartbeats do not create extra
samples. Inconclusive checks do not split an outage; a conclusive healthy
sample ends it. The summary reports interval outliers separately. The observed
seven-event regression sequence (337, 335, 333, 293, 333 and 334 seconds)
produces seven events, six intervals and flags the 293-second interval.

The LuCI page provides copy controls for current diagnosis/evidence,
periodicity, coverage and recent events. Recent history starts in a compact
Summary view. Selecting Details displays one event's structured diagnostic
fields; its complete JSON is available in a separately collapsed Raw JSON
disclosure. Copy summary exports only the human-readable rows, Copy full JSON
exports the original event array, and Copy event exports the selected event.
Clipboard API is used when available, with a textarea/`execCommand` fallback
for local HTTP. Copy operations report success or failure. The ARP log follows
the same pattern: a text summary, collapsed per-record details, and separately
opened raw JSON, plus full-log copy/export.

### Upgrade migration

Version 0.9.0-r2 introduced the `arp_keepalive` UCI section, but named it
`main`, which collided with the existing `monitor 'main'` section. UCI rejects
the resulting clean-install config as invalid. OpenWrt also preserves
`/etc/config/wanguard` as a conffile during package upgrades, so a system
upgraded from 0.9.0-r1 can retain a valid old file without that section. The
LuCI `TypedSection` then has no matching section and displays no options. The
Wanguard 0.9.6 includes the migrator, first-boot migration hook, and regression
fixture. The feed installs these files from the versioned release archive
instead of carrying duplicate local copies. The migration repairs only the
known duplicate-name line in an r2-generated config, then runs idempotently
after a live APK install and from first-boot defaults for offline image
upgrades. It adds only a missing section and missing default keys, preserves
existing settings, commits only when it changed the file, and asks the running
daemon to reload. The daemon's existing UCI reload path applies the values to
runtime status.

## Validation

Run the release's UCI migration regression fixture after the package prepare
step with:

```sh
python3 feeds/packages2/net/wanguard/tests/config-migration.py
```

It covers an old conffile with no ARP section, a partially populated section
with user-selected values, and repeat execution without further changes. The
fixture uses a small UCI command stub. The target VM also exercised a clean APK
install, migration of a missing section, and repair of a reconstructed 0.9.0-r2
duplicate-name config with the real `uci` parser; all pre-existing values were
retained and the name collision was removed.

Fixture tests: `make test` from the Wanguard source tree. The dedicated ARP
network test creates and removes a uniquely named local veth pair and must be
run as root:

```sh
make objs/arp-keepalive-test
sudo sh tests/arp_keepalive-net.sh objs/arp-keepalive-test
```

The veth test exercises a unicast request/reply, a nonresponsive gateway and
timeout, gateway target change, link loss, and Disabled/Automatic/Always mode
transitions. It does not touch physical interfaces or test an operator WAN.
The LuCI JavaScript is syntax-checked with Node; full browser/runtime behavior
was checked in an isolated QEMU INTREPID VM over host-only HTTP. The page loaded
the new settings and showed conditional fields for Disabled, Automatic, and
Always. Save & Apply persisted mode, interval, hold, and log-level values; the
daemon's `ubus status` reported the applied Always/2-second/Off settings after a
test-only WAN interface was supplied. The Recent events Summary rendered 500
rows from a 600-record retained-history fixture without embedded raw JSON;
opening one event showed its fields while Raw JSON remained collapsed. A real
browser input event exercised the HTTP clipboard fallback successfully for
Copy summary and Copy retained log. Full JSON and per-event copy controls were
present. The ARP tab rendered generated Full-level request records as collapsed
details, with raw JSON nested and closed. This VM check used an isolated
192.0.2.0/30 host-only link and a snapshot-backed test disk; it did not contact
the Internet or alter the saved test image. It did not substitute for testing
on a physical gateway or its real WAN.
