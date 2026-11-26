'use strict';

import { cursor } from 'uci';
import * as fs from 'fs';
import * as ubus from 'ubus';
import * as resolv from 'resolv';

const PACKAGE = 'parental';
const RUNTIME_DIR = '/var/run/parental';
const SERVERS_FILE = RUNTIME_DIR + '/servers.conf';
const RESTRICTED_FILE = RUNTIME_DIR + '/restricted.conf';
const LOCK_FILE = RUNTIME_DIR + '/lock';
const PENDING_FILE = RUNTIME_DIR + '/pending';
const CONFDIR_FILE = 'parental.conf';

const RESTRICTED_MODES = {
    moderate: {
        target: 'restrictmoderate.youtube.com',
        address: '216.239.38.119'
    },
    strict: {
        target: 'restrict.youtube.com',
        address: '216.239.38.120'
    }
};

const YOUTUBE_DOMAINS = [
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtubei.googleapis.com',
    'youtube.googleapis.com',
    'www.youtube-nocookie.com'
];

function normalize_domain(domain) {
    if (type(domain) != 'string')
        die('Invalid domain type');

    domain = lc(trim(domain));

    if (length(domain) > 253 ||
        !match(domain, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/))
        die('Invalid domain: ' + domain);

    for (let label in split(domain, '.')) {
        if (length(label) > 63 ||
            !match(label, /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/))
            die('Invalid domain label: ' + label);
    }

    return domain;
}

function domain_matches(domain, parent) {
    if (domain == parent)
        return true;

    let offset = length(domain) - length(parent) - 1;

    return offset >= 0 &&
        substr(domain, offset) == '.' + parent;
}

function open_config() {
    let ctx = cursor();

    if (!ctx || !ctx.load(PACKAGE))
        die('Unable to load parental configuration');

    return ctx;
}

function enabled_option(value, section) {
    if (value != null && value !== '0' && value !== '1')
        die('Invalid enabled flag in ' + section);

    return value == '1';
}

function validate_mode(mode) {
    if (mode !== 'off' && mode !== 'moderate' && mode !== 'strict')
        die('Invalid YouTube Restricted Mode');
}

function normalize_domains(entries) {
    if (type(entries) != 'array')
        die('Invalid domain list');

    let domains = [];
    let seen = {};

    for (let entry in entries) {
        let domain = normalize_domain(entry);

        if (!seen[domain]) {
            seen[domain] = true;
            push(domains, domain);
        }
    }

    return domains;
}

function read_config(ctx) {
    let config = {
        enabled: enabled_option(ctx.get(PACKAGE, 'main', 'enabled'), 'main'),
        restricted: ctx.get(PACKAGE, 'restricted', 'mode') ?? 'off',
        services: []
    };

    validate_mode(config.restricted);

    ctx.foreach(PACKAGE, 'service', function(s) {
        let entries = s.domain ?? [];

        if (type(entries) == 'string')
            entries = [entries];

        push(config.services, {
            id: s['.name'],
            name: s.name ?? s['.name'],
            enabled: enabled_option(s.enabled, s['.name']),
            domains: normalize_domains(entries)
        });
    });

    return config;
}

export function load_config() {
    return read_config(open_config());
}

export function render(config) {
    let servers = [];
    let restricted = [];
    let blocked = {};

    let effective = 'off';

    if (!config.enabled)
        return { servers, restricted, effective };

    for (let service in config.services) {
        if (!service.enabled)
            continue;

        for (let domain in service.domains) {
            if (!blocked[domain]) {
                blocked[domain] = true;
                push(servers, 'server=/' + domain + '/');
            }
        }
    }

    let youtube_blocked = false;

    for (let domain in YOUTUBE_DOMAINS) {
        for (let parent in keys(blocked)) {
            if (domain_matches(domain, parent))
                youtube_blocked = true;
        }
    }

    if (youtube_blocked) {
        effective = 'blocked';
    }
    else if (config.restricted != 'off') {
        let mode = RESTRICTED_MODES[config.restricted];

        effective = config.restricted;

        push(restricted,
            'host-record=' + mode.target + ',' + mode.address);

        for (let domain in YOUTUBE_DOMAINS) {
            push(restricted,
                'cname=' + domain + ',' + mode.target);
        }
    }

    return { servers, restricted, effective };
}

function config_status(config, rules) {

    let services = [];

    for (let service in config.services) {
        push(services, {
            id: service.id,
            name: service.name,
            enabled: service.enabled,
            blocked: config.enabled && service.enabled,
            domains: length(service.domains)
        });
    }

    return {
        enabled: config.enabled,
        restricted: {
            configured: config.restricted,
            effective: rules.effective
        },
        services,
        rules: {
            servers: length(rules.servers),
            restricted: length(rules.restricted)
        }
    };
}

function ensure_directory(path) {
    if (fs.stat(path)?.type != 'directory' &&
        !fs.mkdir(path, 0755) &&
        fs.stat(path)?.type != 'directory')
        die('Unable to create directory: ' + path);
}

function with_lock(callback) {
    ensure_directory(RUNTIME_DIR);

    let lock = fs.open(LOCK_FILE, 'a');

    if (!lock)
        die('Unable to open parental lock file');

    let result;

    try {
        if (!lock.lock('x'))
            die('Unable to acquire parental lock');

        result = callback();
    }
    catch (e) {
        lock.close();
        die(e.message ?? sprintf('%s', e));
    }

    lock.close();
    return result;
}

function confdir_accepts_file(filters) {
    let includes = false;
    let included = false;

    for (let filter in filters) {
        if (!length(filter) || filter == '*')
            continue;

        let include = substr(filter, 0, 1) == '*';
        let suffix = include ? substr(filter, 1) : filter;
        let offset = length(CONFDIR_FILE) - length(suffix);
        let matches = offset > 0 && substr(CONFDIR_FILE, offset) == suffix;

        if (!include && matches)
            return false;

        includes = includes || include;
        included = included || (include && matches);
    }

    return !includes || included;
}

function dnsmasq_instance() {
    let ctx = cursor();
    let instances = [];

    if (!ctx || !ctx.load('dhcp'))
        die('Unable to load dnsmasq configuration');

    ctx.foreach('dhcp', 'dnsmasq', function(s) {
        let confdir = s.confdir || '/tmp/dnsmasq.' + s['.name'] + '.d';

        if (type(confdir) != 'string')
            die('Invalid dnsmasq configuration directory');

        let parts = split(confdir, ',');
        let directory = shift(parts);

        if (substr(directory, 0, 1) != '/')
            die('Invalid dnsmasq configuration directory');

        push(instances, {
            id: s['.name'],
            serversfile: s.serversfile,
            confdir: directory,
            restrictedfile: directory + '/' + CONFDIR_FILE,
            confdir_accepts_file: confdir_accepts_file(parts),
            port: s.port ?? '53'
        });
    });

    if (length(instances) != 1)
        die('Exactly one dnsmasq instance is required');

    return instances[0];
}

function integration_error(instance) {
    if (instance.serversfile != SERVERS_FILE)
        return 'Parental DNS integration is not configured';

    if (!instance.confdir_accepts_file)
        return 'Dnsmasq conf-dir filters exclude ' + CONFDIR_FILE;

    if (type(instance.port) != 'string' ||
        !match(instance.port, /^[0-9]{1,5}$/) ||
        +instance.port < 1 || +instance.port > 65535)
        return 'Dnsmasq requires a valid, nonzero DNS port';

    let runtime = fs.stat(RUNTIME_DIR);
    let confdir = fs.stat(instance.confdir);

    if (runtime && confdir &&
        runtime.inode == confdir.inode &&
        runtime.dev.major == confdir.dev.major &&
        runtime.dev.minor == confdir.dev.minor)
        return 'Dnsmasq conf-dir must differ from the parental runtime directory';

    return null;
}

function require_integration(instance) {
    let error = integration_error(instance);

    if (error)
        die(error);

    ensure_directory(instance.confdir);
}

function serialize_rules(rules) {
    return length(rules) ? join('\n', rules) + '\n' : '';
}

function rule_files(instance, rules) {
    let servers = serialize_rules(rules.servers);
    let restricted = serialize_rules(rules.restricted);

    return {
        servers,
        restricted,
        servers_changed: fs.readfile(SERVERS_FILE) !== servers,
        restricted_changed: fs.readfile(instance.restrictedfile) !== restricted,
        mirror_changed: fs.readfile(RESTRICTED_FILE) !== restricted
    };
}

function write_file(path, content) {
    if (fs.writefile(path, content) !== length(content))
        die('Unable to write ' + path);
}

function publish_rules(instance, files) {
    // Keep the servers file inode intact for the dnsmasq ujail bind mount.
    if (files.servers_changed)
        write_file(SERVERS_FILE, files.servers);
    if (files.mirror_changed)
        write_file(RESTRICTED_FILE, files.restricted);
    if (files.restricted_changed)
        write_file(instance.restrictedfile, files.restricted);
}

function pending_action() {
    let pending = fs.readfile(PENDING_FILE);

    // An unreadable or damaged marker may represent an interrupted restart.
    if (pending == null && !fs.stat(PENDING_FILE))
        return null;

    return pending == 'reload' ? 'reload' : 'restart';
}

function record_pending(action) {
    let temporary = PENDING_FILE + '.tmp';

    write_file(temporary, action);

    if (!fs.rename(temporary, PENDING_FILE))
        die('Unable to record pending activation');
}

function clear_pending() {
    if (fs.stat(PENDING_FILE) && !fs.unlink(PENDING_FILE))
        die('Unable to clear pending activation');
}

function service_call(method, args) {
    let conn = ubus.connect(null, 1);

    if (!conn)
        die('Unable to connect to ubus');

    let result;
    let error;

    try {
        result = conn.call('service', method, args);
        error = ubus.error();
    }
    catch (e) {
        conn.disconnect();
        die(e.message ?? sprintf('%s', e));
    }

    conn.disconnect();

    if (error)
        die('Dnsmasq service ' + method + ' failed: ' + error);

    return result;
}

function dnsmasq_running(instance) {
    try {
        let services = service_call('list', { name: 'dnsmasq' });

        if (type(services) != 'object')
            return null;

        return services.dnsmasq?.instances?.[instance.id]?.running == true;
    }
    catch (e) {
        return null;
    }
}

function dns_probe(ctx, instance) {
    // The default assumes the selected dnsmasq instance serves localhost.
    let address = ctx.get(PACKAGE, 'main', 'dns_probe_address') ?? '127.0.0.1';
    let name = ctx.get(PACKAGE, 'main', 'dns_probe_name') ?? 'localhost';

    if (!iptoarr(address))
        die('Invalid DNS probe address');

    if (name !== 'localhost')
        name = normalize_domain(name);

    let server = +instance.port == 53 ? address : address + '#' + instance.port;

    return { name, server };
}

function wait_dnsmasq(instance, probe) {
    let deadline = clock(true)[0] + 10;

    for (let attempt = 0; attempt < 20 && clock(true)[0] < deadline; attempt++) {
        if (dnsmasq_running(instance)) {
            try {
                let result = resolv.query(probe.name, {
                    type: ['A'],
                    nameserver: [probe.server],
                    timeout: 250,
                    retries: 1
                });

                if (length(result?.[probe.name]?.A ?? []))
                    return;
            }
            catch (e) {
                // The configured DNS endpoint is not ready yet.
            }
        }

        if (attempt < 19)
            sleep(250);
    }

    die('Dnsmasq did not answer the readiness query at ' + probe.server);
}

function activate(instance, action, probe) {
    if (action == 'restart') {
        if (system('/etc/init.d/dnsmasq restart') != 0)
            die('Unable to restart dnsmasq');

        wait_dnsmasq(instance, probe);
    }
    else if (action == 'reload') {
        if (!dnsmasq_running(instance))
            die('Dnsmasq instance is not confirmed running');

        service_call('signal', {
            name: 'dnsmasq',
            instance: instance.id,
            signal: 1
        });
        // procd acknowledges delivery. SIGHUP processing is asynchronous.
    }
}

function read_integration(instance, rules) {
    let files = rule_files(instance, rules);
    let error = integration_error(instance);

    return {
        instance,
        configured: error == null,
        error,
        pending: pending_action(),
        runtime: {
            dnsmasq_running: dnsmasq_running(instance),
            servers_match: !files.servers_changed,
            restricted_match: !files.restricted_changed
        }
    };
}

export function status() {
    return with_lock(function() {
        let config = load_config();
        return config_status(config, render(config));
    });
}

export function integration_status() {
    return with_lock(function() {
        return read_integration(dnsmasq_instance(), render(load_config()));
    });
}

export function snapshot() {
    return with_lock(function() {
        let config = load_config();
        let rules = render(config);

        return {
            success: true,
            config: config_status(config, rules),
            integration: read_integration(dnsmasq_instance(), rules)
        };
    });
}

export function apply(mutate) {
    return with_lock(function() {
        let instance = dnsmasq_instance();
        require_integration(instance);

        let ctx = open_config();
        let changed = mutate ? mutate(ctx) : false;
        let rules = render(read_config(ctx));
        let probe = dns_probe(ctx, instance);
        let files = rule_files(instance, rules);
        let pending = pending_action();
        let action = 'none';

        // Recreating a missing servers file requires a new ujail bind mount.
        if (files.restricted_changed || !fs.stat(SERVERS_FILE) || pending == 'restart' ||
            dnsmasq_running(instance) === false)
            action = 'restart';
        else if (files.servers_changed || pending == 'reload')
            action = 'reload';

        if (action != 'none')
            record_pending(action);

        if (changed && !ctx.commit(PACKAGE))
            die('Unable to commit parental configuration');

        publish_rules(instance, files);
        activate(instance, action, probe);
        clear_pending();

        return {
            success: true,
            action,
            servers_changed: files.servers_changed,
            restricted_changed: files.restricted_changed,
            effective: rules.effective
        };
    });
}

export function prepare_boot() {
    return with_lock(function() {
        let instance = dnsmasq_instance();
        require_integration(instance);

        let ctx = open_config();
        let rules = render(read_config(ctx));
        dns_probe(ctx, instance);

        let files = rule_files(instance, rules);
        let pending = pending_action();

        // The boot hook runs before dnsmasq starts. Keep an existing retry
        // marker and journal changes in case staging is interrupted.
        if (files.servers_changed || files.mirror_changed || files.restricted_changed) {
            record_pending('restart');
            publish_rules(instance, files);

            if (!pending)
                clear_pending();
        }

        return true;
    });
}

function set_option(ctx, section, option, value) {
    if (ctx.get(PACKAGE, section, option) === value)
        return false;

    if (!ctx.set(PACKAGE, section, option, value))
        die('Unable to update ' + section + '.' + option);

    return true;
}

export function set_enabled(enabled) {
    return apply(function(ctx) {
        return set_option(ctx, 'main', 'enabled', enabled ? '1' : '0');
    });
}

export function set_service(service, enabled) {
    if (type(service) != 'string' || !length(service))
        die('Missing service identifier');

    return apply(function(ctx) {
        if (ctx.get(PACKAGE, service) != 'service')
            die('Unknown service: ' + service);

        return set_option(ctx, service, 'enabled', enabled ? '1' : '0');
    });
}

export function set_all(enabled) {
    return apply(function(ctx) {
        let changed = false;
        let services = [];

        ctx.foreach(PACKAGE, 'service', function(s) {
            push(services, s['.name']);
        });

        for (let service in services)
            changed = set_option(ctx, service, 'enabled', enabled ? '1' : '0') || changed;

        return changed;
    });
}

export function set_restricted(mode) {
    validate_mode(mode);

    return apply(function(ctx) {
        return set_option(ctx, 'restricted', 'mode', mode);
    });
}


export function service_list() {
    return with_lock(function() {
        let services = load_config().services;
        return { success: true, services, revision: sprintf('%J', services) };
    });
}

export function save_services(revision, submitted) {
    if (type(revision) != 'string' || type(submitted) != 'array')
        die('A service list and its revision are required');

    return apply(function(ctx) {
        let current = read_config(ctx).services;

        if (revision !== sprintf('%J', current))
            die('Services changed since this editor was opened. Refresh the list and try again.');

        let existing = {};
        let kept = {};
        let candidates = [];

        for (let service in current)
            existing[service.id] = service;

        for (let service in submitted) {
            if (type(service) != 'object' ||
                type(service.id) != 'string' || type(service.name) != 'string')
                die('Invalid service entry');

            let id = service.id;
            let name = trim(service.name);

            if (!length(name) || length(name) > 80 || match(name, /[[:cntrl:]]/))
                die('Enter a service name of 1 to 80 characters without control characters');

            if (id != '') {
                if (!existing[id] || kept[id])
                    die('Unknown or duplicate service: ' + id);
                kept[id] = true;
            }

            let domains = normalize_domains(service.domains);
            if (!length(domains) && (id == '' || length(existing[id].domains)))
                die('Add at least one domain for ' + name);

            push(candidates, { id, name, domains });
        }

        let changed = false;
        let next_id = 1;

        for (let service in candidates) {
            let id = service.id;
            let previous = existing[id];

            if (id == '') {
                id = 'custom_' + next_id++;
                while (ctx.get(PACKAGE, id) != null)
                    id = 'custom_' + next_id++;

                if (!ctx.set(PACKAGE, id, 'service'))
                    die('Unable to create service');

                set_option(ctx, id, 'enabled', '0');
                changed = true;
            }

            if (!previous || previous.name !== service.name)
                changed = set_option(ctx, id, 'name', service.name) || changed;

            if (!previous || sprintf('%J', previous.domains) !== sprintf('%J', service.domains)) {
                if (!ctx.set(PACKAGE, id, 'domain', service.domains))
                    die('Unable to update domains for ' + service.name);
                changed = true;
            }
        }

        for (let service in current) {
            if (!kept[service.id]) {
                if (!ctx.delete(PACKAGE, service.id))
                    die('Unable to remove service: ' + service.id);
                changed = true;
            }
        }

        return changed;
    });
}
