# Parental for OpenWrt

Copy `package/parental` into the OpenWrt source tree. Select
`luci-app-parental` in menuconfig for the UI and backend, or select
`parental` for the CLI and backend alone. Build the image or use a configured
OpenWrt SDK. The package format is selected by that build tree.

```sh
make package/parental/compile V=s
```

The backend package declares `/etc/config/parental` as a configuration file.
Fresh defaults leave the master switch, service blocks and Restricted Mode
off. The two service lists contain the 7 YouTube and 10 Netflix domains
validated on the development router. No legacy migration is included.

## dnsmasq integration

The backend expects a single dnsmasq instance, with the UCI `serversfile`
option set to `/var/run/parental/servers.conf`. A custom conf-dir must accept
`parental.conf`. This package leaves DHCP and DNS configuration under the
administrator's control.

For a new installation, verify that the instance has no conflicting
serversfile. Set the option in the image's existing DHCP configuration,
or configure it after package installation and reboot so that
`S18parental` can create the rule files before dnsmasq starts:

```sh
uci show 'dhcp.@dnsmasq[0]'
uci set 'dhcp.@dnsmasq[0].serversfile=/var/run/parental/servers.conf'
uci commit dhcp
reboot
```

On a router with the integration already configured, refresh rpcd after
installing the package in place and log in to LuCI again:

```sh
/etc/init.d/rpcd restart
parentalctl status
ubus call service list '{"name":"parental","verbose":true}'
```

If removing the packages, remove the parental serversfile setting and the
generated parental.conf from the active dnsmasq conf-dir before restarting
dnsmasq. Keep other dnsmasq files and user settings in place.

## Review notes (0.1.0 release 2)

The overview distinguishes configured selections from observed rule-file and
service status. It does not claim DNS enforcement is independently verified.
The YouTube verification link opens in a separate tab. The editor continues
to use revision-checked RPC updates; new services remain unblocked by default.

A manual reapply also restarts a confirmed stopped dnsmasq instance, even
when rule files are unchanged. An unknown procd state is not treated as a
confirmed stopped service.

The package deliberately does not claim ownership of arbitrary DHCP settings.
Installation alone does not configure DNS integration. Before removal, first
disable parental, remove only its own serversfile setting and generated
parental.conf, commit dhcp and restart dnsmasq. Then remove the packages.
The LuCI pages use English source strings wrapped in the translation helper;
no translation catalogs are supplied.

DNS-based restrictions do not terminate existing connections or prevent
clients from using another DNS resolver. Only one dnsmasq instance is supported.
For a nonstandard DNS listener, configure main.dns_probe_address and optionally
main.dns_probe_name in /etc/config/parental.

## Release 3

Service editing is integrated into the overview. Add, edit and remove use
LuCI modal dialogs and the existing revision-checked RPC service list.
The separate editor menu and view are removed. Service blocking remains
immediate; editor changes are applied only on explicit save or removal.

## Release 4

The LuCI overview opens on Services, with General settings and DNS status
on the second tab. The selected tab survives RPC refreshes. Bulk actions
and DNS diagnostics use the normal LuCI page action footer. When the master
switch is off, restriction controls are disabled in the UI, but service
editing remains available and configured selections are preserved. The
service editor uses standard LuCI field layout and retains multiline domain
editing. Backend, CLI, RPC and ACL behavior are unchanged.
