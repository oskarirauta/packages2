# INTREPID Wanguard integration

Wanguard 0.9.8 provides conclusive-outage aggregates independent of lifecycle
alert thresholds, condition-aware periodicity, persisted coverage/outage
checkpoints, ARP activity history, RTT summaries, and a progressive-disclosure
LuCI view. The separately maintained LuCI package is versioned with the daemon.
The package recipe retains the idempotent UCI migration needed by existing
installations. These changes do not alter configured WAN recovery policy.

## ARP keepalive

`/etc/config/wanguard` has an `arp_keepalive` section. `mode` defaults to
`disabled`; `automatic` activates after a conclusive `gateway_unreachable`
diagnosis, and `always` keeps it active whenever the configured WAN has an
Ethernet IPv4 default gateway. Automatic mode holds it for 1800 seconds after
the latest qualifying outage; new incidents extend the deadline. PPP and other
non-Ethernet WANs are reported as not applicable.

The daemon sends ordinary Ethernet/IPv4 ARP requests on the netifd layer-3
device, using the configured source IPv4 and interface MAC. A known neighbor
MAC is used for unicast; otherwise requests are broadcast. It does not send
gratuitous ARP, alter routes or the kernel neighbor table, restart interfaces,
or renew DHCP. ARP replies demonstrate only local gateway reachability.

The root service uses its existing AF_PACKET privilege; no new package or
capability is required. Logging uses a bounded asynchronous queue and bounded
rotation. The default is `/tmp/wanguard-arp.log`; configured paths are limited
to `/tmp` and `/var/log`. `off` suppresses routine request records but retains
lifecycle events and counters, `anomalies` adds timeouts and material errors,
and `full` records individual requests and results.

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

`interval` accepts 1–3600 seconds; `automatic_hold` accepts 60–86400 seconds.
Periodic timing samples capture the ARP state at outage start. Intervals that
cross a keepalive, configuration, or monitoring-gap boundary are excluded from
like-condition periodicity estimates. Possible patterns from three outages
are explicitly preliminary; five comparable outages are required for
confirmation.

## History and presentation

The LuCI page uses three levels: a compact connection overview, expandable
analysis, and closed-by-default incident, measurement, and event details.
Serialized JSON is not rendered. Copy exports human-readable text; Copy JSON
exports the complete relevant source data. Clipboard fallback supports local
HTTP.

With `history.persistent_path` configured, a separate atomically replaced
`.state` snapshot persists outage aggregates, recent periodicity samples,
coverage transitions, and ARP activity periods. A restart gap is unknown, not
available or downtime. Detailed JSONL history remains separately bounded. If
persistent history is disabled, aggregates cover only the current daemon
session.

## UCI migration

Version 0.9.0-r2 introduced an `arp_keepalive` section named `main`, colliding
with the existing `monitor 'main'`. UCI rejects that duplicate. A conffile
upgrade from 0.9.0-r1 can also retain a valid config without the section. The
package migrator repairs only the known duplicate-name line, adds missing
section/default keys idempotently, preserves existing values, commits only on
change, and asks the running daemon to reload. It runs after live APK install
and from first-boot defaults for offline image upgrades.

## Verification

Run the UCI migration fixture after package preparation:

```sh
python3 feeds/packages2/net/wanguard/tests/config-migration.py
```

The Wanguard source `make test` suite covers diagnoses, outage statistics,
periodicity, persistent coverage restore and related state machines. The
privileged veth test covers ARP request/reply, timeout, gateway change, link
loss, RTT timing under delayed polling, and mode transitions:

```sh
make objs/arp-keepalive-test
sudo sh tests/arp_keepalive-net.sh objs/arp-keepalive-test
```

The veth test is isolated and does not test a physical WAN. Automated source
and package checks do not replace the maintainer's LuCI visual review or
physical gateway validation.
