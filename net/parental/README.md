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
