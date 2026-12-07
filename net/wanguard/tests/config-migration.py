#!/usr/bin/env python3
"""Exercise the package UCI migration against a small isolated UCI stub."""

import os
import pathlib
import re
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
TOPDIR = ROOT.parents[3]
PKG_VERSION = re.search(r"^PKG_VERSION:=(\S+)$", (ROOT / "Makefile").read_text(), re.M).group(1)
MIGRATORS = sorted((TOPDIR / "build_dir").glob(
    f"target-*/wanguard-{PKG_VERSION}/package/files/wanguard-config-migrate"))
if len(MIGRATORS) != 1:
    raise SystemExit("expected one extracted Wanguard %s source; run the package prepare step first" % PKG_VERSION)
MIGRATOR = MIGRATORS[0]

MOCK_UCI = r'''#!/usr/bin/env python3
import os, pathlib, sys
state = pathlib.Path(os.environ["UCI_STATE"])
args = sys.argv[1:]
if args and args[0] == "-q": args = args[1:]
lines = state.read_text().splitlines() if state.exists() else []
cmd = args[0]
if cmd == "show":
    print("\n".join(lines))
    sys.exit(0)
if cmd == "get":
    key = args[1]
    for line in lines:
        if line.startswith(key + "="):
            print(line.split("=", 1)[1]); sys.exit(0)
    sys.exit(1)
if cmd == "set":
    key, value = args[1].split("=", 1)
    lines = [line for line in lines if not line.startswith(key + "=")]
    lines.append(key + "=" + value)
    state.write_text("\n".join(lines) + "\n")
    sys.exit(0)
if cmd == "add":
    name = "cfg_migrate"
    key = args[1] + "." + name
    lines.append(key + "=" + args[2])
    state.write_text("\n".join(lines) + "\n")
    print(name); sys.exit(0)
if cmd == "commit":
    counter = pathlib.Path(os.environ["UCI_COMMITS"])
    count = int(counter.read_text()) if counter.exists() else 0
    counter.write_text(str(count + 1)); sys.exit(0)
sys.exit(2)
'''


def run_case(initial, expected, expected_section="wanguard.keepalive", raw_config=None, migrated_config=None):
    with tempfile.TemporaryDirectory(prefix="wanguard-uci-migration-") as tmp:
        root = pathlib.Path(tmp)
        bindir = root / "bin"
        bindir.mkdir()
        fake = bindir / "uci"
        fake.write_text(MOCK_UCI)
        fake.chmod(0o755)
        state = root / "state"
        state.write_text(initial)
        commits = root / "commits"
        config_file = root / "etc/config/wanguard"
        config_file.parent.mkdir(parents=True)
        if raw_config is not None:
            config_file.write_text(raw_config)
        env = os.environ.copy()
        env.update(PATH=f"{bindir}:{env['PATH']}", UCI_STATE=str(state), UCI_COMMITS=str(commits),
                   WANGUARD_CONFIG_FILE=str(config_file))
        subprocess.run([str(MIGRATOR)], env=env, check=True)
        first = state.read_text()
        assert expected_section + "=arp_keepalive" in first, first
        if migrated_config is not None:
            assert config_file.read_text() == migrated_config
        for line in expected.splitlines():
            assert line in first, (line, first)
        subprocess.run([str(MIGRATOR)], env=env, check=True)
        assert state.read_text() == first, "second migration changed the UCI data"
        assert commits.read_text() == "1", "migration should commit only once"


def main():
    run_case("wanguard.monitor=monitor\nwanguard.monitor.enabled=1\n",
             "wanguard.monitor=monitor\nwanguard.monitor.enabled=1\n"
             "wanguard.keepalive=arp_keepalive\nwanguard.keepalive.mode=disabled\n"
             "wanguard.keepalive.interval=1\nwanguard.keepalive.requests_per_cycle=1\nwanguard.keepalive.automatic_hold=1800\n"
             "wanguard.keepalive.log_level=anomalies\nwanguard.keepalive.log_path=/tmp/wanguard-arp.log\n"
             "wanguard.keepalive.log_max_bytes=262144\nwanguard.keepalive.slow_threshold_ms=250\n")
    run_case("wanguard.keepalive=arp_keepalive\nwanguard.keepalive.mode=always\n"
             "wanguard.keepalive.interval=1\nwanguard.monitor=monitor\n",
             "wanguard.keepalive=arp_keepalive\nwanguard.keepalive.mode=always\n"
             "wanguard.keepalive.interval=1\nwanguard.keepalive.requests_per_cycle=1\nwanguard.keepalive.automatic_hold=1800\n"
             "wanguard.monitor=monitor\n"
             "wanguard.keepalive.log_level=anomalies\nwanguard.keepalive.log_path=/tmp/wanguard-arp.log\n"
             "wanguard.keepalive.log_max_bytes=262144\nwanguard.keepalive.slow_threshold_ms=250\n")
    run_case("wanguard.main=monitor\nwanguard.main.enabled=1\n"
             "wanguard.keepalive=arp_keepalive\nwanguard.keepalive.mode=always\n"
             "wanguard.keepalive.interval=1\n",
             "wanguard.main=monitor\nwanguard.main.enabled=1\n"
             "wanguard.keepalive=arp_keepalive\nwanguard.keepalive.mode=always\n"
             "wanguard.keepalive.interval=1\nwanguard.keepalive.requests_per_cycle=1\nwanguard.keepalive.automatic_hold=1800\n"
             "wanguard.keepalive.log_level=anomalies\nwanguard.keepalive.log_path=/tmp/wanguard-arp.log\n"
             "wanguard.keepalive.log_max_bytes=262144\nwanguard.keepalive.slow_threshold_ms=250\n",
             raw_config="config monitor 'main'\n option enabled '1'\n"
                         "config arp_keepalive 'main'\n option mode 'always'\n",
             migrated_config="config monitor 'main'\n option enabled '1'\n"
                             "config arp_keepalive 'keepalive'\n option mode 'always'\n")
    run_case("wanguard.keepalive=arp_keepalive\nwanguard.keepalive.requests_per_cycle=4\n",
             "wanguard.keepalive=arp_keepalive\nwanguard.keepalive.requests_per_cycle=4\n"
             "wanguard.keepalive.mode=disabled\nwanguard.keepalive.interval=1\n"
             "wanguard.keepalive.automatic_hold=1800\nwanguard.keepalive.log_level=anomalies\n"
             "wanguard.keepalive.log_path=/tmp/wanguard-arp.log\n"
             "wanguard.keepalive.log_max_bytes=262144\nwanguard.keepalive.slow_threshold_ms=250\n")
    print("config migration: legacy defaults, explicit cycle count and idempotence passed")


if __name__ == "__main__":
    main()
