"use strict";
"require view";
"require rpc";
"require form";
"require ui";
"require uci";
"require poll";
"require wanguard.ui as wanguardUI";

var callStatus = rpc.declare({ object: 'wanguard', method: 'status', expect: {} });
var callHistory = rpc.declare({ object: 'wanguard', method: 'history', expect: {} });
var callArpLog = rpc.declare({ object: 'wanguard', method: 'arp_log', expect: {} });
var callStartSession = rpc.declare({ object: 'wanguard', method: 'start_session', expect: {} });
var callResetHistory = rpc.declare({ object: 'wanguard', method: 'reset_history', expect: {} });
var callPause = rpc.declare({ object: 'wanguard', method: 'pause', params: ['duration', 'reason'], expect: {} });
var callResume = rpc.declare({ object: 'wanguard', method: 'resume', params: ['reason'], expect: {} });

function safeCall(call, fallback) {
	return Promise.resolve().then(call).catch(function() {
		return fallback;
	});
}

function copyText(text, feedback) {
	function done(ok) { feedback.textContent = ok ? _('Copied') : _('Copy failed'); }
	if (navigator.clipboard && navigator.clipboard.writeText) {
		navigator.clipboard.writeText(text).then(function() { done(true); }, function() { fallback(); });
		return;
	}
	fallback();
	function fallback() {
		var field = document.createElement('textarea');
		field.value = text;
		field.setAttribute('readonly', '');
		field.style.position = 'fixed'; field.style.opacity = '0';
		document.body.appendChild(field); field.select();
		var ok = false;
		try { ok = document.execCommand('copy'); } catch (e) {}
		document.body.removeChild(field); done(ok);
	}
}

function copyControl(label, getText) {
	var feedback = E('span', { 'class': 'cbi-value-description', 'aria-live': 'polite' }, '');
	return E('span', {}, [ E('button', { 'class': 'cbi-button cbi-button-neutral', 'type': 'button', 'click': function() {
		copyText(getText(), feedback);
	} }, label), ' ', feedback ]);
}

function durationText(seconds) {
	if (seconds === null || seconds === undefined || seconds === '') return _('Unknown');
	seconds = Number(seconds);
	if (!Number.isFinite(seconds)) return _('Unknown');
	seconds = Math.max(0, seconds);
	if (seconds > 0 && seconds < 0.05) return _('<0.1 s');
	if (seconds < 60) return seconds.toFixed(seconds % 1 ? 1 : 0) + ' s';
	seconds = Math.floor(seconds);
	var days = Math.floor(seconds / 86400); seconds %= 86400;
	var hours = Math.floor(seconds / 3600); seconds %= 3600;
	var minutes = Math.floor(seconds / 60); seconds %= 60;
	var parts = [];
	if (days) parts.push(_('%d d').format(days));
	if (hours) parts.push(_('%d h').format(hours));
	if (minutes) parts.push(_('%d min').format(minutes));
	if (!parts.length || seconds) parts.push(_('%d s').format(seconds));
	return parts.join(' ');
}

function percentText(value) {
	if (value === null || value === undefined || value === '') return _('Unknown');
	value = Number(value);
	if (!Number.isFinite(value)) return _('Unknown');
	if (value < 100 && value >= 99.95) return '>99.9%';
	if (value > 0 && value < 0.05) return '<0.1%';
	return (value === 100 ? '100' : value.toFixed(1)) + '%';
}

function rateText(bitsPerSecond) {
	var n = Number(bitsPerSecond);
	if (!Number.isFinite(n)) return _('Unknown');
	if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + ' Gbit/s';
	if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + ' Mbit/s';
	if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(0) + ' kbit/s';
	return Math.round(n) + ' bit/s';
}

function rttText(milliseconds) {
	if (milliseconds === null || milliseconds === undefined || milliseconds === '') return _('Unknown');
	var n = Number(milliseconds);
	if (!Number.isFinite(n)) return _('Unknown');
	return (Number.isInteger(n) ? String(n) : n.toFixed(2)) + ' ms';
}

var refreshWanguardView = null;

function captureOpenDetails(root) {
	if (!root || !root.querySelectorAll) return [];
	return Array.prototype.map.call(root.querySelectorAll('details'), function(node, index) {
		var key = node.getAttribute && node.getAttribute('data-preserve-key');
		return [key ? '@' + key : index, node.open];
	});
}

function restoreOpenDetails(root, state) {
	if (!root || !root.querySelectorAll) return;
	var nodes = root.querySelectorAll('details');
	state.forEach(function(item) {
		if (typeof item[0] === 'string' && item[0].charAt(0) === '@') {
			var key = item[0].slice(1);
			Array.prototype.some.call(nodes, function(node) {
				if (node.getAttribute && node.getAttribute('data-preserve-key') === key) { node.open = item[1]; return true; }
				return false;
			});
		} else if (nodes[item[0]]) nodes[item[0]].open = item[1];
	});
}

function localTime(milliseconds) {
	if (!milliseconds) return _('Unknown');
	var date = new Date(Number(milliseconds));
	try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(date); }
	catch (e) { return date.toLocaleString(); }
}

function localDate(milliseconds) {
	if (!milliseconds) return _('Unknown date');
	var date = new Date(Number(milliseconds));
	try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(date); }
	catch (e) { return date.toLocaleDateString(); }
}

function localClock(milliseconds) {
	if (!milliseconds) return _('Unknown time');
	var date = new Date(Number(milliseconds));
	try { return new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(date); }
	catch (e) { return date.toLocaleTimeString(); }
}

var selectedWindow = '24h';

function humanValue(value) {
	if (value === null || value === undefined || value === '') return _('Unknown');
	if (typeof value === 'boolean') return value ? _('Yes') : _('No');
	if (Array.isArray(value)) return value.length ? _('%d items').format(value.length) : _('None');
	if (typeof value === 'object') return _('Structured details are available through Copy JSON.');
	if (typeof value === 'string' && value.indexOf('=') >= 0) {
		var parts = value.split(/;\s*/).map(function(part) {
			var pair = part.match(/^([a-z0-9_]+)=(.*)$/i);
			if (!pair) return part.trim();
			var key = pair[1], val = pair[2];
			if (['session_id', 'cycle_id', 'outage_id', 'started_at_ms', 'time_ms'].includes(key)) return '';
			if (key === 'started_at' && /^\d+$/.test(val)) return _('Started: %s').format(localTime(Number(val) * 1000));
			if (key === 'startup_grace_seconds' && /^\d+$/.test(val)) return _('Startup grace period: %s').format(durationText(Number(val)));
			if (key === 'interval_seconds') return _('Check interval: %s').format(durationText(Number(val)));
			if (key === 'reason') return reasonText(val);
			if (key === 'enabled') return val === 'true' ? _('WAN monitoring enabled') : _('WAN monitoring disabled');
			if (key === 'recovery_action') return _('Recovery policy: %s').format(val === 'none' ? _('Monitor only') : val === 'ifdown_ifup' ? _('Restart WAN interface') : val === 'reboot' ? _('Reboot router') : val);
			var labels = { duration_seconds: _('Duration'), reason: _('Reason'), outage_interrupted: _('Outage interrupted'), interface: _('WAN interface') };
			return (labels[key] || key.replace(/_/g, ' ')) + ': ' + val;
		});
		return parts.filter(Boolean).join(' · ');
	}
	if (typeof value === 'string' && /^[\[{]/.test(value.trim())) {
		try {
			var parsed = JSON.parse(value);
			if (parsed && typeof parsed === 'object') return _('Structured details are available through Copy JSON.');
		} catch (e) {}
	}
	return String(value);
}

function eventLabel(type, reason) {
	var labels = {
		diagnostic_outage_started: _('Confirmed connectivity outage'),
		diagnostic_outage_recovered: _('Connection recovered'),
		outage_started: _('Outage response started'),
		outage_recovered: _('Outage response completed'),
		connectivity_lost: _('Connectivity loss threshold reached'),
		connectivity_restored: _('Connection restored'),
		connectivity_established: _('Connectivity established'),
		monitor_started: _('Monitor started'),
		monitor_stopping: _('Monitor stopping'),
		monitor_pause_started: _('Monitoring paused'),
		monitor_pause_ended: _('Monitoring resumed'),
		monitor_configuration_reloaded: _('Configuration changed'),
		monitor_configuration_enabled: _('Monitoring enabled'),
		monitor_configuration_disabled: _('Monitoring disabled'),
		monitor_configuration_reload_failed: _('Configuration reload failed'),
		probe_worker_failed: _('Measurement worker error'),
		recovery_started: _('Recovery action started'),
		recovery_verified: _('Recovery verified'),
		recovery_failed: _('Recovery action failed'),
		recovery_verification_failed: _('Recovery verification failed'),
		recovery_verification_timeout: _('Recovery verification timed out'),
		recovery_down_unconfirmed: _('WAN shutdown was not confirmed'),
		recovery_up_unconfirmed: _('WAN startup was not confirmed'),
		recovery_interface_up_requested: _('WAN startup requested'),
		reboot_blocked: _('Reboot action blocked'),
		reboot_requested: _('Router reboot requested'),
		diagnosis_changed: _('Connection diagnosis changed'),
		monitor_starting: _('Monitoring started'),
		monitoring_session_started: _('New monitoring session started'),
		monitoring_history_reset: _('Monitoring history reset'),
		heartbeat: _('Heartbeat'),
		activated: _('ARP keepalive activated'),
		deactivated: _('ARP keepalive stopped'),
		arp_cycle: _('ARP request cycle'),
		maintenance_extended: _('ARP keepalive period extended'),
		target_changed: _('ARP target changed'),
		arp_query: _('ARP request'),
		arp_cycle_interrupted: _('ARP request cycle interrupted')
	};
	var reasons = {
		confirmed_diagnostic_outage: _('after a confirmed connectivity outage'),
		confirmed_gateway_unreachable: _('after the gateway became unreachable'),
		automatic_maintenance_expired: _('because the automatic maintenance period ended'),
		configuration_disabled: _('because it was disabled in settings'),
		configuration_mode_changed: _('because the configured mode changed'),
		link_lost: _('because the network link was lost'),
		gateway_changed: _('because the gateway changed'),
		always: _('because Always mode is enabled'),
		history_reset_while_active: _('while keepalive remained active after history reset')
	};
	var label = labels[type] || String(type || _('Event')).replace(/_/g, ' ');
	if (!reason) return label;
	return label + ' ' + (reasons[reason] || String(reason).replace(/_/g, ' '));
}

function humanizeLogValue(value) {
	var raw=String(value == null ? '' : value), normalized=raw.toLowerCase();
	var known={reply:_('Reply'),timeout:_('Timeout'),timed_out:_('Timed out'),unicast:_('Unicast'),broadcast:_('Broadcast'),configuration_mode_changed:_('Configuration changed'),configuration_disabled:_('Disabled in settings'),automatic_maintenance_expired:_('Automatic maintenance period ended'),confirmed_diagnostic_outage:_('Confirmed connectivity outage')};
	if (known[normalized]) return known[normalized];
	var text=raw.replace(/_/g,' ');
	return text ? text.charAt(0).toUpperCase()+text.slice(1) : _('Unknown');
}

function reasonText(reason) {
	if (String(reason || '').toLowerCase() === 'waiting for a confirmed gateway outage')
		return _('Waiting for a confirmed gateway outage.');
	var values = {
		configuration_disabled: _('Disabled in settings'),
		configuration_mode_changed: _('Configuration changed'),
		'waiting for a confirmed gateway outage': _('Waiting for a confirmed gateway outage.'),
		automatic_maintenance_expired: _('The automatic maintenance period ended'),
		link_lost: _('The eligible network link was lost'),
		gateway_changed: _('The gateway changed'),
		always: _('Always mode is enabled'),
		confirmed_diagnostic_outage: _('A confirmed connectivity outage triggered it'),
		confirmed_gateway_unreachable: _('The gateway became unreachable'),
		history_reset_while_active: _('Monitoring history was reset while keepalive remained active')
	};
	return values[reason] || humanizeLogValue(reason || _('Unknown'));
}

function parseEventDetail(value) {
	if (value && typeof value === 'object' && !Array.isArray(value)) return value;
	if (typeof value !== 'string' || !value) return {};
	if (/^[\[{]/.test(value.trim())) {
		try { var parsed = JSON.parse(value); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed; }
		catch (e) {}
	}
	var result = {}, parts = value.split(/;\s*/);
	parts.forEach(function(part) {
		var match = part.match(/^([a-z0-9_]+)=(.*)$/i);
		if (match) result[match[1]] = match[2];
	});
	return result;
}

function eventDescription(ev) {
	var type = ev.type || '', diagnosis = ev.diagnosis || '';
	if (type === 'heartbeat') return diagnosis === 'healthy' ? _('Connection remains healthy.') : _('Monitoring process is healthy; connection status: %s.').format(diagnosisLabel(diagnosis));
	if (type === 'connectivity_established' || type === 'connectivity_restored') return _('WAN connectivity confirmed.');
	if (type === 'monitor_started') return _('Initial diagnostics completed.');
	if (type === 'monitor_starting') {
		var startup = parseEventDetail(ev.detail).startup_grace_seconds;
		return startup != null && /^\d+$/.test(String(startup)) ? _('Waiting for measurements. Startup grace period: %s.').format(durationText(Number(startup))) : _('Waiting for measurements.');
	}
	if (type === 'monitoring_session_started') return _('Previous monitoring history retained.');
	if (type === 'monitor_configuration_reloaded') {
		var config = parseEventDetail(ev.detail);
		if (config.enabled === 'true') return _('WAN monitoring enabled.');
		if (config.enabled === 'false') return _('WAN monitoring disabled.');
		return _('Configuration updated.');
	}
	if (type === 'monitor_configuration_enabled') return _('WAN monitoring enabled.');
	if (type === 'monitor_configuration_disabled') return _('WAN monitoring disabled.');
	if (type === 'diagnostic_outage_started') return diagnosisLabel(diagnosis) + '.';
	if (type === 'diagnostic_outage_recovered') return _('The confirmed connectivity outage ended.');
	if (type === 'monitor_pause_started') return _('Monitoring paused as requested.');
	if (type === 'monitor_pause_ended') return _('Monitoring resumed.');
	if (type === 'recovery_started') return _('A configured recovery action started.');
	if (type === 'recovery_verified') return _('WAN connectivity passed recovery verification.');
	if (type === 'probe_worker_failed' || type.indexOf('failed') >= 0 || type.indexOf('error') >= 0)
		return _('The operation reported an error.');
	if (ev.detail && typeof ev.detail === 'string' && !parseEventDetail(ev.detail).enabled)
		return humanValue(ev.detail);
	if (diagnosis && diagnosis !== 'healthy') return diagnosisLabel(diagnosis) + '.';
	return '';
}

function eventDetailFields(ev) {
	var fields = [], data = parseEventDetail(ev.detail), type = ev.type || '';
	if (['heartbeat', 'connectivity_established', 'connectivity_restored', 'monitor_started', 'monitor_starting'].includes(type)) return fields;
	function add(label, value) {
		if (value === undefined || value === null || value === '') return;
		fields.push([label, value]);
	}
	Object.keys(data).forEach(function(key) {
		var value = data[key], number = Number(value);
		if (key === 'started_at' || key === 'started_at_ms' || key === 'session_id' || key === 'outage_id' || key === 'cycle_id' || key === 'time_ms') return;
		if (key === 'startup_grace_seconds') add(_('Startup grace period'), durationText(number));
		else if (key === 'interval_seconds') add(_('Check interval'), durationText(number));
		else if (key === 'duration_seconds' || key === 'uptime_seconds') add(key === 'uptime_seconds' ? _('Monitor uptime') : _('Duration'), durationText(number));
		else if (key === 'observed_duration_ms') add(_('Observed outage duration'), durationText(number / 1000));
		else if (key === 'ended_at_ms') add(_('Recovered at'), localTime(number));
		else if (key === 'enabled') add(_('WAN monitoring'), String(value) === 'true' ? _('Enabled') : _('Disabled'));
		else if (key === 'recovery_action') add(_('Recovery policy'), value === 'none' ? _('Monitor only') : value === 'ifdown_ifup' ? _('Restart WAN interface') : value === 'reboot' ? _('Reboot router') : String(value));
		else if (key === 'mode' || key === 'previous_mode' || key === 'new_mode') add(key === 'mode' ? _('Mode') : key === 'previous_mode' ? _('Previous mode') : _('New mode'), modeLabel(String(value).toLowerCase()));
		else if (key === 'reason' || key === 'deactivation_reason') add(_('Reason'), reasonText(String(value)));
		else if (key === 'interface' || key === 'device') add(_('WAN interface'), value);
		else if (key === 'outage_interrupted') add(_('Active outage interrupted'), String(value) === 'true' ? _('Yes') : _('No'));
		else if (key === 'diagnosis') add(_('Diagnosis'), diagnosisLabel(value));
		else if (key === 'recovered') add(_('Recovered'), String(value) === 'true' ? _('Yes') : _('No'));
		else if (key === 'confidence') add(_('Confidence'), String(value));
		else if (key === 'result') add(_('Result'), String(value));
		else if (key === 'error') add(_('Error'), String(value));
		else if (key === 'detail') add(_('Details'), humanValue(value));
		else if (key === 'time_ms' || /_at_ms$/.test(key)) add(key.replace(/_at_ms$/, '').replace(/_/g, ' '), localTime(number));
		else if (/seconds$/.test(key) && Number.isFinite(number)) add(key.replace(/_seconds$/, '').replace(/_/g, ' '), durationText(number));
		else if (key === 'wan_diagnosis') add(_('Connection diagnosis'), diagnosisLabel(value));
	});
	if (!Object.keys(data).length && (type.indexOf('failed') >= 0 || type.indexOf('error') >= 0) && ev.detail)
		add(_('Error'), humanValue(ev.detail));
	[['result', _('Result')], ['duration_seconds', _('Duration')], ['error', _('Error')]].forEach(function(pair) {
		var value = ev[pair[0]];
		if (pair[0] === 'duration_seconds' && value != null) value = durationText(value);
		if (value != null && value !== '' && !fields.some(function(field) { return field[0] === pair[1]; })) add(pair[1], value);
	});
	if (ev.outage_id != null && type.indexOf('diagnostic_outage') === -1) add(_('Outage reference'), ev.outage_id);
	return fields;
}

function modeLabel(mode) {
	return ({ automatic: _('Automatic'), always: _('Always'), disabled: _('Disabled') })[mode] || _('Unknown');
}

function stateLabel(state) {
	return ({ active: _('Active'), inactive: _('Inactive'), disabled: _('Disabled'), unknown: _('Unknown'), running: _('Running'), paused: _('Paused'), healthy: _('Healthy'), offline: _('Offline') })[String(state || '').toLowerCase()] || _('Unknown');
}

function windowLabel(window) {
	return ({ '1h': _('Last hour'), '12h': _('Last 12 hours'), '24h': _('Last 24 hours'), '7d': _('Last 7 days'), session: _('Current session'), all: _('All available history') })[window] || _('Unknown period');
}

function windowPeriodName(window) {
	return ({ '1h': _('1-hour'), '12h': _('12-hour'), '24h': _('24-hour'), '7d': _('7-day') })[window] || _('selected');
}

function periodicityLabel(value) {
	return ({
		possible_periodic_spacing: _('Possible repeating pattern'),
		confirmed_regular_spacing: _('Repeating pattern supported'),
		preliminary_irregular_spacing: _('Intervals are irregular so far'),
		sufficient_samples_irregular: _('No stable repeating pattern observed'),
		conditions_not_comparable: _('Conditions changed between outages'),
		insufficient_samples: _('Not enough comparable intervals')
	})[value] || (value ? String(value).replace(/_/g, ' ') : _('Unknown'));
}

function diagnosisLabel(value) {
	var diagnoses = {
		healthy: _('Healthy'), gateway_unreachable: _('Gateway unreachable'),
		upstream_unreachable: _('External connectivity unavailable'), dns_degraded: _('DNS degraded'),
		interface_down: _('WAN interface down'), no_ipv4: _('No WAN IPv4 address'),
		no_default_route: _('No default route'), starting: _('Waiting for measurements'),
		inconclusive: _('Insufficient measurement evidence')
	};
	return diagnoses[value] || String(value || _('Unknown')).replace(/_/g, ' ');
}

function statusPanel(status, eventHistory, pauseControls) {
	if (!status)
		return E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('Connection overview')),
			E('p', { 'class': 'cbi-value-description' }, _('Wanguard daemon is unavailable. Start the service to view live status.'))
		]);

	var state = status.state || 'starting';
	var confidence = status.confidence || 'inconclusive';
	var facts = status.checks || {};
	var allPeriodicity = status.periodicity || {};
	var periodicity = (status.periodicity_windows || {})[selectedWindow] || (selectedWindow === 'session' ? (allPeriodicity.current_session || {}) : allPeriodicity);
	var selectedPeriodicity = periodicity;
	var coverage = status.coverage || {};
	var outages = status.diagnostic_outages || {};
	var windows = status.statistics_windows || {};
	var arp = status.arp_keepalive || {};
	var selected = windows[selectedWindow] || {};
	var arpComparison = selected.arp_activity_comparison || {};
	var selectedHasMeasurements = Number(selected.actual_tracking_seconds || 0) > 0;
	var snapshotMs = Number(status.status_at_ms || Date.now());
	var selectedStartMs = selectedWindow === 'session' && status.monitoring_session ? Number(status.monitoring_session.started_at_ms) :
		selectedWindow === 'all' ? 0 : snapshotMs - Number(selectedWindow.replace(/[^0-9]/g, '')) * (selectedWindow.indexOf('h') >= 0 ? 3600000 : selectedWindow.indexOf('d') >= 0 ? 86400000 : 1000);
	var incidents = Array.isArray(outages.recent_incidents) ? outages.recent_incidents.slice(-100).reverse().filter(function(i) {
		var started = Number(i.started_at_ms || 0), ended = Number(i.ended_at_ms || 0);
		return (!selectedStartMs || !ended || ended >= selectedStartMs) && started <= snapshotMs;
	}) : [];
	var lastCheckMs=Number(status.last_check_at||0)*1000;
	var checkInSession=!status.monitoring_session||lastCheckMs>=Number(status.monitoring_session.started_at_ms||0);
	var currentTime = !status.last_check_available ? _('No completed measurement') : !checkInSession ? _('Previous session · %s').format(localTime(lastCheckMs)) : localTime(lastCheckMs);
	var fresh = status.last_check_available && checkInSession && !status.checks_stale && !status.paused && status.monitor_enabled;
	var connectionText = !status.monitor_enabled ? _('Not monitored') : status.paused ? status.last_check_available ? _('Last known: %s').format(diagnosisLabel(status.last_check_diagnosis || state)) : _('Not currently monitored') : diagnosisLabel(state);
	var periodicityText = selectedPeriodicity.status === 'possible_periodic_spacing' ? _('Possible repeating pattern: about %s between outages (%s variation), based on %d comparable intervals. This is preliminary and does not establish cause.').format(durationText(selectedPeriodicity.mean_seconds), percentText(selectedPeriodicity.variation_percent), selectedPeriodicity.interval_count || 0) :
		selectedPeriodicity.status === 'confirmed_regular_spacing' ? _('A repeating interval is supported by %d events: about %s, with %s variation. Timing does not establish cause.').format(selectedPeriodicity.event_count || 0, durationText(selectedPeriodicity.mean_seconds), percentText(selectedPeriodicity.variation_percent)) :
		selectedPeriodicity.status === 'preliminary_irregular_spacing' ? _('Three or more comparable outages are available, but their intervals are irregular so far.') :
		selectedPeriodicity.status === 'sufficient_samples_irregular' ? _('Enough comparable outages were observed; no stable repeating interval was found.') :
		selectedPeriodicity.status === 'conditions_not_comparable' ? _('Outages were observed, but measurement conditions changed between them. No cross-condition interval was used.') :
		_('Not enough comparable intervals for a preliminary estimate (%d / 2 intervals; %d excluded).').format(selectedPeriodicity.interval_count || 0, selectedPeriodicity.excluded_interval_count || 0);

	var selectedOutages = selected.confirmed_outages == null ? null : Number(selected.confirmed_outages);
	var metrics = selectedHasMeasurements ? E('div', { 'class': 'wanguard-kpi-grid' }, [
		wanguardUI.kpi(_('Availability'), percentText(selected.connectivity_availability_percent)),
		wanguardUI.kpi(_('Confirmed outages'), selected.confirmed_outages == null ? _('Unknown') : String(selected.confirmed_outages), selected.active_outage ? _('One outage is active') : null),
		wanguardUI.kpi(_('Total downtime'), selected.confirmed_downtime_seconds == null ? _('Unknown') : durationText(selected.confirmed_downtime_seconds)),
		wanguardUI.kpi(_('Monitoring duration'), durationText(selected.actual_tracking_seconds)),
		wanguardUI.kpi(_('Measurement coverage'), percentText(selected.measurement_coverage_percent)),
		wanguardUI.kpi(_('Measured time'), durationText(selected.known_state_seconds))
	]) : null;
	var periodNoteLines = [];
	if (selectedHasMeasurements) {
		if (selected.active_outage) periodNoteLines.push(_('A confirmed outage is currently active.'));
		else if (selectedOutages == null) periodNoteLines.push(_('Outage count is unavailable for this period.'));
		else if (selectedOutages === 0) periodNoteLines.push(_('No confirmed outages were recorded in this period.'));
		else if (selectedOutages === 1) periodNoteLines.push(_('One confirmed outage was recorded in this period.'));
		else periodNoteLines.push(_('%d confirmed outages were recorded in this period.').format(selectedOutages));
	} else {
		periodNoteLines.push(_('There is not enough measurement data to assess this period yet.'));
	}
	if (selected.window_fully_available === false && selectedWindow !== 'all') {
		periodNoteLines.push(selectedWindow === 'session' ? _('Only %s of the current session is available.').format(durationText(selected.actual_tracking_seconds || 0)) : _('Only %s of the selected %s period is available.').format(durationText(selected.actual_tracking_seconds || 0), windowPeriodName(selectedWindow)));
	}
	var periodNote = E('p', { 'class': 'cbi-value-description wanguard-period-note' }, periodNoteLines.map(function(line) { return E('span', { 'class': 'wanguard-period-note-line' }, line); }));
	var sessionStartedMs = Number(status.monitoring_session && status.monitoring_session.started_at_ms || 0);
	var historyStartedMs = Number(selected.available_history_since_ms || coverage.history_start_at_ms || 0);
	var periodContext = [E('div', {}, [E('span', { 'class': 'wanguard-meta-label' }, _('History available since')), E('strong', {}, localTime(historyStartedMs))])];
	if (sessionStartedMs && Math.abs(sessionStartedMs - historyStartedMs) > 1000)
		periodContext.push(E('div', {}, [E('span', { 'class': 'wanguard-meta-label' }, _('Current session began')), E('strong', {}, localTime(sessionStartedMs))]));
	var resumeNow = status.paused ? E('div', { 'class': 'wanguard-resume-now' }, [
		E('div', {}, [E('strong', {}, _('Monitoring paused'))]),
		status.pause_reason ? E('div', {}, reasonText(status.pause_reason)) : null,
		status.pause_started_at ? E('div', {}, [E('span', { 'class': 'wanguard-meta-label' }, _('Paused since')), E('strong', {}, localTime(Number(status.pause_started_at) * 1000))]) : null,
		status.pause_duration_seconds ? E('div', {}, [E('span', { 'class': 'wanguard-meta-label' }, _('Remaining')), E('strong', {}, durationText(status.pause_remaining_seconds))]) : E('div', {}, _('Resume is manual')),
		E('button', { 'class': 'cbi-button cbi-button-positive', 'type': 'button', 'click': function() {
			callResume('Resumed from Status').then(function(r) { if (r && r.ok && refreshWanguardView) refreshWanguardView(); });
		} }, _('Resume monitoring'))
	]) : null;
	var overview = E('section', { 'class': 'cbi-section wanguard-status-overview' }, [
		E('div', { 'class': 'wanguard-section-heading' }, [E('h3', {}, _('Connection overview')),
			wanguardUI.stateBadge(connectionText, status.paused || !status.monitor_enabled ? 'unknown' : status.connectivity_lost ? 'offline' : state)]),
		E('div', { 'class': 'wanguard-status-meta' }, [
			E('div', {}, [E('span', { 'class': 'wanguard-meta-label' }, _('Monitoring')), wanguardUI.monitorCapsule(status.paused ? _('Paused') : status.monitor_enabled ? _('Running') : _('Disabled'), status.paused ? 'paused' : status.monitor_enabled ? 'running' : 'disabled')]),
			E('div', {}, [E('span', { 'class': 'wanguard-meta-label' }, _('Latest check')), E('strong', {}, fresh ? currentTime : _('Stale · %s').format(currentTime))]),
			E('div', {}, [E('label', { 'class': 'wanguard-meta-label', 'for': 'wanguard-summary-period' }, _('Summary period')), (function() { var select = E('select', { 'id': 'wanguard-summary-period', 'change': function(ev) { selectedWindow = ev.target.value; if (refreshWanguardView) refreshWanguardView(); } }, ['1h','12h','24h','7d','session','all'].map(function(key) {
				return E('option', { 'value': key }, windowLabel(key));
			})); select.value = selectedWindow; return select; })()])
		]),
		resumeNow,
		E('div', { 'class': 'wanguard-period-context' }, periodContext),
		metrics,
		periodNote,
		selected.active_outage ? E('p', { 'class': 'alert-message' }, _('Active outage: %s so far').format(durationText(outages.active_duration_seconds))) : null,
		E('div', { 'class': 'wanguard-arp-overview' }, [E('div', { 'class': 'wanguard-section-heading' }, [E('h4', {}, _('ARP keepalive')), wanguardUI.stateBadge(arp.active ? _('Active') : stateLabel(arp.state || 'inactive'), arp.active ? 'active' : arp.state || 'inactive')]),
		E('div', {}, [_('Mode: '), modeLabel(arp.configured_mode || arp.mode), ' · ', _('Requests per cycle: %d').format(Number(arp.requests_per_cycle || 1))]),
			E('p', { 'class': 'cbi-value-description' }, arp.active ? reasonText(arp.activation_reason) : reasonText(arp.reason))]),
		copyControl(_('Copy summary'), function() { return [
			'Wanguard connection summary',
			'Connection: ' + connectionText, 'Monitoring: ' + (status.paused ? 'Paused' : status.monitor_enabled ? 'Running' : 'Disabled'),
			'Selected period: ' + windowLabel(selectedWindow),
			'Monitoring started: ' + localTime(selectedWindow === 'session' && status.monitoring_session ? status.monitoring_session.started_at_ms : selected.available_history_since_ms || coverage.history_start_at_ms),
			'Latest measurement: ' + currentTime,
			'Available history: ' + durationText(selected.actual_tracking_seconds || 0),
			'Measured time: ' + durationText(selected.known_state_seconds || 0),
			'Availability: ' + percentText(selected.connectivity_availability_percent),
			'Confirmed outages: ' + (selected.confirmed_outages == null ? 'unknown' : selected.confirmed_outages),
			'Observed downtime: ' + (selected.confirmed_downtime_seconds == null ? 'unknown' : durationText(selected.confirmed_downtime_seconds)),
			'Measurement coverage: ' + percentText(selected.measurement_coverage_percent),
			'ARP keepalive:', 'Mode: ' + (arp.configured_mode || arp.mode || 'unknown'),
			'Activity: ' + (arp.active ? 'Active' : (arp.state || 'Inactive')),
			'Reason: ' + (arp.active ? (arp.activation_reason || 'unknown') : (arp.reason || 'none'))
		].join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify({ status: status, statistics_windows: windows, events: eventHistory || [] }, null, 2); }),
			E('div', { 'class': 'wanguard-history-controls' + (status.paused ? ' wanguard-history-controls-paused' : '') }, [
			E('h4', {}, _('Monitoring history')),
			E('div', {}, [
			E('p', {}, status.paused ? _('Reset all deletes Wanguard history but preserves configuration and current keepalive activity.') : _('Start new session keeps previous history and begins a separate session view. Reset all deletes Wanguard history and keeps its configuration and current keepalive activity.')),
			(function() { var feedback = E('span', { 'aria-live': 'polite' }, ''); return E('span', {}, [
				E('button', { 'class': 'cbi-button cbi-button-neutral', 'type': 'button', 'style': status.paused ? 'display:none' : '', 'click': function() { callStartSession().then(function(r) { feedback.textContent = r && r.ok ? _('New monitoring session started') : (r && r.error || _('Unable to start session')); if (r && r.ok) { selectedWindow = 'session'; if (refreshWanguardView) refreshWanguardView(); } }); } }, _('Start new session')),
				' ', E('button', { 'class': 'cbi-button cbi-button-negative', 'type': 'button', 'click': function() { if (!window.confirm(_('Permanently delete all Wanguard monitoring history? Configuration and current keepalive activity will be preserved.'))) return; callResetHistory().then(function(r) { feedback.textContent = r && r.ok ? _('Monitoring history reset') : (r && r.error || _('Unable to reset history')); if (r && r.ok) { selectedWindow = 'session'; if (refreshWanguardView) refreshWanguardView(); } }); } }, _('Reset all')),
				' ', feedback
			]); })()
		])])
	]);

	var analysisRows = [];
	var priorSessions = Array.isArray(status.monitoring_sessions) ? status.monitoring_sessions : [];
	if (priorSessions.length) {
		var sessionRows = [E('tr', {}, [E('th', {}, _('Started')), E('th', {}, _('Ended')), E('th', {}, _('Duration')), E('th', {}, _('Outages')), E('th', {}, _('Availability')), E('th', {}, _('Coverage')), E('th', {}, _('Downtime'))])];
		priorSessions.slice().reverse().forEach(function(s) {
			var w = s.statistics || {};
			var measured = Number(w.known_state_seconds || 0) > 0;
			var duration = s.ended_at_ms && s.started_at_ms ? Math.max(0, (Number(s.ended_at_ms) - Number(s.started_at_ms)) / 1000) : null;
			sessionRows.push(E('tr', {}, [E('td', {}, localTime(s.started_at_ms)), E('td', {}, localTime(s.ended_at_ms)),
				E('td', {}, duration == null ? _('Unknown') : durationText(duration)),
				E('td', {}, String(w.confirmed_outages == null ? _('Unknown') : w.confirmed_outages)),
				E('td', {}, measured && w.connectivity_availability_percent != null ? percentText(w.connectivity_availability_percent) : _('Unknown')),
				E('td', {}, w.measurement_coverage_percent == null ? _('Unknown') : percentText(w.measurement_coverage_percent)),
				E('td', {}, w.confirmed_downtime_seconds == null ? _('Unknown') : durationText(w.confirmed_downtime_seconds))]));
		});
		analysisRows.push(E('h4', {}, _('Previous monitoring sessions')), E('table', { 'class': 'table wanguard-table' }, sessionRows));
	}
	var hasOutages = Number(selected.confirmed_outages || 0) > 0;
	var hasArpPeriods = (arp.activity_periods || []).length > 0 || !!arp.current_activity_period;
	if (hasOutages) analysisRows.push(E('p', {}, periodicityText));
	else if (!hasArpPeriods) analysisRows.push(E('p', { 'class': 'cbi-value-description' }, _('No confirmed outages in the selected period; outage pattern analysis is not needed yet.')));
	if (Number(selected.confirmed_outages || 0) > 0) {
		analysisRows.push(E('p', {}, [_('Outages: '), String(selected.confirmed_outages || 0), ' — ', _('recovered'), ': ', String(selected.recovered_outages || 0), ' — ', _('average completed duration'), ': ', durationText(selected.average_completed_outage_seconds)]));
		analysisRows.push(E('p', {}, [_('Typical interval: '), durationText(selectedPeriodicity.median_seconds), ' — ', _('variation'), ': ', percentText(selectedPeriodicity.variation_percent), ' — ', _('comparable intervals'), ': ', String(selectedPeriodicity.interval_count || 0), ' / ', String(selectedPeriodicity.candidate_interval_count || 0), ' — ', _('excluded'), ': ', String(selectedPeriodicity.excluded_interval_count || 0)]));
	}
	var comparisons = [[windowLabel(selectedWindow), selectedPeriodicity], [_('ARP passive'), selectedPeriodicity.arp_passive || {}], [_('ARP active'), selectedPeriodicity.arp_active || {}]];
	if (hasOutages) analysisRows.push(E('table', { 'class': 'table wanguard-table' }, [
		E('tr', {}, [E('th', {}, _('Conditions')), E('th', {}, _('Outages')), E('th', {}, _('Comparable intervals')), E('th', {}, _('Pattern'))])
	].concat(comparisons.map(function(item) {
		var p = item[1];
		return E('tr', {}, [E('td', {}, item[0]), E('td', {}, String(p.event_count || 0)), E('td', {}, String(p.interval_count || 0) + ' / ' + String(p.candidate_interval_count || 0)), E('td', {}, periodicityLabel(p.status))]);
	}))));
	if (hasOutages && selectedHasMeasurements) {
		analysisRows.push(E('h4', {}, _('Availability history')));
		analysisRows.push(wanguardUI.availabilityTableRows(windows, durationText, _));
	}
	var hasArpEvidence = hasArpPeriods || arp.active || Number(arp.requests_sent || 0) > 0 || Number(arp.rtt_sample_count || 0) > 0;
	if (hasArpEvidence) {
		analysisRows.push(E('div', { 'class': 'wanguard-section-heading wanguard-arp-analysis-heading' }, [E('h4', {}, _('ARP keepalive analysis')), wanguardUI.stateBadge(arp.active ? _('Active') : stateLabel(arp.state || 'inactive'), arp.active ? 'active' : arp.state || 'inactive')]));
		analysisRows.push(E('p', {}, [modeLabel(arp.configured_mode || arp.mode), ' · ', _('%s requests').format(String(arp.requests_sent || 0)), ' · ', _('%s replies').format(String(arp.responses_received || 0))]));
		analysisRows.push(E('p', { 'class': 'cbi-value-description' }, [_('Current daemon session: '), _('timeouts %s; errors %s').format(String(arp.timeouts || 0), String(arp.errors || 0)), ' · ', reasonText(arp.active ? arp.activation_reason : arp.reason)]));
		if (Number(arp.rtt_sample_count || 0) > 0)
			analysisRows.push(E('div', { 'class': 'wanguard-kpi-grid wanguard-arp-rtt-grid' }, [
				wanguardUI.kpi(_('Latest RTT'), rttText(arp.last_rtt_ms)),
				wanguardUI.kpi(_('Median RTT'), rttText(arp.median_rtt_ms)),
				wanguardUI.kpi(_('p95 RTT'), rttText(arp.p95_rtt_ms), _('%d recent replies').format(arp.rtt_window_samples || 0))
			]));
		analysisRows.push(E('p', { 'class': 'cbi-value-description' }, _('ARP replies show local gateway reachability only. Periods with changed keepalive or monitoring conditions are not joined into one periodic pattern. Observed correlation does not establish that keepalive caused a change in outages.')));
	}
	if (hasArpPeriods || hasOutages) analysisRows.push(E('h4', {}, _('Observed connection by keepalive activity')));
	var arpComparisonRows=[E('tr', {}, [E('th', {}, _('Period')), E('th', {}, _('Measured')), E('th', {}, _('Outage starts*')), E('th', {}, _('Downtime')), E('th', {}, _('Availability')), E('th', {}, _('Coverage'))])];
	['passive','active'].forEach(function(key) {
			var c=arpComparison[key]||{};
			arpComparisonRows.push(E('tr', {}, [E('td', {}, key==='active'?_('ARP active'):_('ARP passive')),
				E('td', {}, c.tracked_seconds>0?durationText(c.measured_seconds):_('Unknown')), E('td', {}, String(c.retained_outage_starts==null?'—':c.retained_outage_starts)),
				E('td', {}, c.tracked_seconds>0?durationText(c.confirmed_downtime_seconds):_('Unknown')),
				E('td', {}, c.measured_seconds>0?percentText(c.availability_percent):_('Unknown')),
				E('td', {}, c.tracked_seconds>0?percentText(c.measurement_coverage_percent):_('Unknown'))]));
	});
	if (Number(arpComparison.unclassified_seconds || 0) > 0.05)
		arpComparisonRows.push(E('tr', {}, [E('td', {}, _('ARP context unknown')), E('td', {}, _('Unknown')), E('td', {}, '—'), E('td', {}, _('Unknown')), E('td', {}, _('Unknown')), E('td', {}, _('Unknown'))]));
	if (hasArpPeriods || hasOutages) analysisRows.push(E('table', { 'class': 'table wanguard-table' }, arpComparisonRows), E('p', {'class':'cbi-value-description'}, _('Outage starts are counted from the bounded retained incident sample. Time, downtime and coverage come from persisted ARP-context coverage; correlation does not prove a causal effect.')));
	analysisRows.push(copyControl(_('Copy operator report'), function() {
		var selectedIncidents = incidents.slice().reverse();
		var starts = (eventHistory || []).filter(function(e) { return e.type === 'diagnostic_outage_started'; });
		function evidence(ev) {
			var c = ev.observations || {};
			var checks = [];
			if (c.physical_carrier_known) checks.push('physical link ' + (c.physical_carrier ? 'connected' : 'down'));
			if (c.interface_up != null) checks.push('WAN interface ' + (c.interface_up ? 'up' : 'down'));
			if (c.has_ipv4 != null) checks.push('IPv4 ' + (c.has_ipv4 ? 'present' : 'missing'));
			if (c.gateway) checks.push('gateway ' + c.gateway);
			if (c.gateway_reachable != null) checks.push('gateway ICMP ' + (c.gateway_reachable ? 'reachable' : 'failed'));
			if (c.upstream_reachable != null) checks.push('external ICMP ' + (c.upstream_reachable ? 'reachable' : 'failed'));
			if (c.local_dns_resolves != null) checks.push('local DNS ' + (c.local_dns_resolves ? 'responded' : 'failed'));
			if (c.external_dns_resolves != null) checks.push('external DNS ' + (c.external_dns_resolves ? 'responded' : 'failed'));
			if (c.gateway_neighbor) checks.push('neighbor ' + (c.gateway_neighbor.state || 'unknown') + (c.gateway_neighbor.mac ? ' (' + c.gateway_neighbor.mac + ')' : ''));
			return checks.length ? checks.join('; ') : _('No complete probe evidence retained for this outage.');
		}
		var periodLabel=windowLabel(selectedWindow);
		function timestampInSelectedPeriod(timestamp) {
			var value=Number(timestamp||0);
			if(!value) return false;
			if(selectedWindow==='all') return true;
			return value>=selectedStartMs && value<=snapshotMs;
		}
		function periodOverlaps(start, end) {
			var startMs=Number(start||0), endMs=Number(end||snapshotMs);
			return startMs<=snapshotMs && endMs>=selectedStartMs;
		}
		var lines = [
			'Wanguard WAN Diagnostic Report',
			'Report generated: ' + localTime(Date.now()),
			'', 'MONITORING PERIOD',
			'Monitoring session began: ' + localTime(status.monitoring_session && status.monitoring_session.started_at_ms),
			'Latest measurement: ' + currentTime,
			'Session duration: ' + durationText(status.monitoring_session && status.monitoring_session.elapsed_seconds),
			'Selected period: ' + periodLabel,
			'Available history since: ' + localTime(selected.available_history_since_ms || status.monitoring_session && status.monitoring_session.started_at_ms),
			'Available history: ' + durationText(selected.actual_tracking_seconds || 0),
			'Measured time: ' + (selected.known_state_seconds == null ? 'unknown' : durationText(selected.known_state_seconds)),
			'Unmeasured or unknown time: ' + (selected.unknown_or_unmeasured_seconds == null ? 'unknown' : durationText(selected.unknown_or_unmeasured_seconds)),
			'Measurement coverage of available history: ' + percentText(selected.measurement_coverage_percent),
			'Selected period fully available: ' + (selected.window_fully_available ? 'yes' : 'no'),
			'', 'CONNECTION RELIABILITY',
			'Confirmed outages: ' + (selected.confirmed_outages == null ? 'unknown' : selected.confirmed_outages),
			'Recovered outages: ' + (selected.recovered_outages == null ? 'unknown' : selected.recovered_outages),
			'Total observed downtime: ' + (selected.confirmed_downtime_seconds == null ? 'unknown' : durationText(selected.confirmed_downtime_seconds)),
			'Availability: ' + (selected.known_state_seconds>0 ? percentText(selected.connectivity_availability_percent) : 'unknown'),
			'', 'ARP KEEPALIVE',
			'Mode: ' + modeLabel(arp.configured_mode || arp.mode),
			'Activity: ' + (arp.active ? 'Active' : stateLabel(arp.state || 'inactive')),
			'Reason: ' + (arp.active && (arp.configured_mode || arp.mode) === 'always' ? _('Always mode is enabled') : reasonText(arp.active ? arp.activation_reason : arp.reason)),
			'Requests / replies / timeouts / errors: ' + [arp.requests_sent || 0, arp.responses_received || 0, arp.timeouts || 0, arp.errors || 0].join(' / '),
			'RTT median / p95: ' + (arp.rtt_sample_count ? rttText(arp.median_rtt_ms) + ' / ' + rttText(arp.p95_rtt_ms) : 'no samples')
		];
		lines.push('', 'KEEPALIVE EFFECTIVENESS IN SELECTED PERIOD');
		['passive','active'].forEach(function(key) {
			var c=arpComparison[key]||{};
			lines.push('ARP '+key+': tracked '+(c.tracked_seconds>0?durationText(c.tracked_seconds):'no known time')+
				'; measured '+(c.tracked_seconds>0?durationText(c.measured_seconds):'unknown')+
				'; outages '+(c.retained_outage_starts==null?'unknown':c.retained_outage_starts)+
				'; downtime '+(c.tracked_seconds>0?durationText(c.confirmed_downtime_seconds):'unknown')+
				'; availability '+(c.measured_seconds>0?percentText(c.availability_percent):'unknown')+
				'; coverage '+(c.tracked_seconds>0?percentText(c.measurement_coverage_percent):'unknown'));
		});
		if(Number(arpComparison.unclassified_seconds||0)>0.05)
			lines.push('ARP context unknown: '+durationText(arpComparison.unclassified_seconds)+'; not attributed to either active or passive keepalive time.');
		lines.push('ARP request and reply totals above cover the current daemon session; RTT summaries use the recent reply sample window.');
		if (selectedIncidents.length) {
			lines.push('', 'OUTAGE TIMING', 'Periodicity: ' + periodicityText,
				'Comparable intervals: ' + (selectedPeriodicity.interval_count || 0) + ' of ' + (selectedPeriodicity.candidate_interval_count || 0),
				'Excluded intervals: ' + (selectedPeriodicity.excluded_interval_count || 0));
			var excludedReasons=(selectedPeriodicity.excluded_interval_reasons||[]);
			if(excludedReasons.length) lines.push('Exclusion reasons: '+excludedReasons.join(', '));
			lines.push('', 'OUTAGE INCIDENTS');
		} else {
			lines.push('', 'No confirmed outages were recorded during the measured period. Periodicity analysis is not applicable.');
		}
		selectedIncidents.forEach(function(i) {
			lines.push('  ' + localTime(i.started_at_ms) + ' — ' + (i.recovered ? localTime(i.ended_at_ms) : 'recovery not observed') + '; ' + durationText(i.observed_duration_seconds) + '; ' + diagnosisLabel(i.diagnosis));
			var startEvent = starts.find(function(e) { return String(e.detail || '').indexOf(String(i.id)) >= 0 || Math.abs(Number(e.time || 0) * 1000 - Number(i.started_at_ms || 0)) < 2000; });
			if (startEvent) lines.push('    Observed: ' + evidence(startEvent));
		});
		(arp.activity_periods || []).forEach(function(p) {
			if(periodOverlaps(p.started_at_ms,p.ended_at_ms))
				lines.push('ARP activity: ' + localTime(p.started_at_ms) + ' — ' + localTime(p.ended_at_ms) + '; mode ' + (p.mode || 'unknown') + '; reason ' + reasonText(p.activation_reason) + '; requests/replies/timeouts/errors ' + [p.requests_sent || 0,p.responses_received || 0,p.timeouts || 0,p.errors || 0].join('/'));
		});
		if (arp.current_activity_period && timestampInSelectedPeriod(arp.current_activity_period.started_at_ms)) lines.push('ARP activity currently open since ' + localTime(arp.current_activity_period.started_at_ms) + '; ' + (arp.current_activity_period.requests_sent || 0) + ' requests, ' + (arp.current_activity_period.responses_received || 0) + ' replies.');
		lines.push('These are measurements and time correlations. They do not prove fault location or causality.');
		return lines.join('\n');
	}));
	analysisRows.push(copyControl(_('Copy JSON'), function() { return JSON.stringify({ periodicity: periodicity, outages: outages, windows: windows, arp_keepalive: arp }, null, 2); }));
	analysisRows.push(copyControl(_('Copy analysis'), function() {
		var lines=['Wanguard period analysis','Selected period: '+windowLabel(selectedWindow),
			'Availability: '+(selected.known_state_seconds>0?percentText(selected.connectivity_availability_percent):'unknown'),
			'Confirmed outages: '+(selected.confirmed_outages==null?'unknown':selected.confirmed_outages),
			'Total downtime: '+(selected.confirmed_downtime_seconds==null?'unknown':durationText(selected.confirmed_downtime_seconds)),
			'Outage timing: '+periodicityText];
		['passive','active'].forEach(function(key){var c=arpComparison[key]||{};lines.push('ARP '+key+': '+(c.measured_seconds>0?durationText(c.measured_seconds)+' measured, '+(c.retained_outage_starts==null?'unknown':c.retained_outage_starts)+' outage starts':'no measured time'));});
		lines.push('The selected periods are compared observationally; this does not establish cause.');
		return lines.join('\n');
	}));
	var analysis = E('details', {}, [E('summary', {}, _('Analysis')), E('div', {}, analysisRows)]);

	var outageTableRows = [E('tr', {}, [E('th', {}, _('Started')), E('th', {}, _('Recovered')), E('th', {}, _('Duration')), E('th', {}, _('Diagnosis'))])];
	incidents.forEach(function(item) {
		outageTableRows.push(E('tr', {}, [E('td', {}, localTime(item.started_at_ms)), E('td', {}, item.recovered ? localTime(item.ended_at_ms) : _('Active / recovery not observed')), E('td', {}, durationText(item.observed_duration_seconds)), E('td', {}, (item.diagnosis || _('Unknown')).replace(/_/g, ' '))]));
	});
	var diagnosticTables = [];
	function probeTable(title, probes, firstColumn) {
		if (!Array.isArray(probes) || !probes.length) return;
		var rows = [E('tr', {}, [E('th', {}, firstColumn), E('th', {}, _('Result')), E('th', {}, _('RTT')), E('th', {}, _('Details'))])];
		probes.forEach(function(probe) {
			var result = probe.success ? _('OK') : probe.timed_out ? _('Timeout') : probe.available === false ? _('Measurement unavailable') : probe.error ? _('Error') : _('Failed');
			var detail = probe.success ? (probe.dns_answer_count != null ? _('%d answers').format(probe.dns_answer_count) : '—') : (probe.error || (probe.error_code ? _('Error code %d').format(probe.error_code) : '—'));
		rows.push(E('tr', {}, [E('td', {}, probe.target || probe.name || _('Unknown')), E('td', {}, result), E('td', {}, probe.success ? rttText(probe.duration_ms) : '—'), E('td', {}, detail)]));
		});
		diagnosticTables.push(E('h4', {}, title), E('table', { 'class': 'table wanguard-table' }, rows));
	}
	var addresses = Array.isArray(facts.ipv4_addresses) ? facts.ipv4_addresses.map(function(a) { return a.address + (a.mask ? '/' + a.mask : ''); }).join(', ') : '';
	var neighbor = facts.gateway_neighbor || {};
	var interfaceRows = [
		E('tr', {}, [E('th', {}, _('WAN interface')), E('td', {}, facts.l3_device || _('Unknown'))]),
		E('tr', {}, [E('th', {}, _('Physical link')), E('td', {}, facts.physical_carrier_known ? facts.physical_carrier ? _('Connected') : _('Disconnected') : _('Unknown'))]),
		E('tr', {}, [E('th', {}, _('IPv4 address')), E('td', {}, addresses || _('Unavailable'))]),
		E('tr', {}, [E('th', {}, _('Default gateway')), E('td', {}, facts.gateway || _('Unavailable'))]),
		E('tr', {}, [E('th', {}, _('Neighbor state / MAC')), E('td', {}, [neighbor.state || _('Unknown'), neighbor.mac ? ' / ' + neighbor.mac : ''].join(''))]),
		E('tr', {}, [E('th', {}, _('Receive / transmit rate')), E('td', {}, rateText(status.rx_bps) + ' / ' + rateText(status.tx_bps))])
	];
	diagnosticTables.push(E('h4', {}, _('Interface and routing')), E('table', { 'class': 'table wanguard-table' }, interfaceRows));
	probeTable(_('ICMP measurements'), facts.ping_tests, _('Target'));
	probeTable(_('DNS measurements'), facts.dns_tests, _('Resolver'));
	var diagnostics = E('details', {}, [E('summary', {}, _('Detailed diagnostics')), E('div', {}, [
		E('p', {}, [_('Last completed check: '), currentTime, ' — ', diagnosisLabel(status.last_check_diagnosis), ' — ', confidence]),
		diagnosticTables.length ? wanguardUI.diagnosticGroups(diagnosticTables) : E('p', {}, _('No measurement details available.')),
		copyControl(_('Copy diagnostics'), function() { return ['Interface: ' + (facts.l3_device || 'unknown'), 'Physical link: ' + (facts.physical_carrier_known ? facts.physical_carrier ? 'connected' : 'disconnected' : 'unknown'), 'IPv4: ' + (addresses || 'unavailable'), 'Gateway: ' + (facts.gateway || 'unavailable'), 'ICMP: ' + (facts.ping_tests || []).map(function(p) { return (p.target || '?') + ' ' + (p.success ? 'OK ' + p.duration_ms + ' ms' : p.timed_out ? 'timeout' : p.error || 'failed'); }).join('; '), 'DNS: ' + (facts.dns_tests || []).map(function(p) { return (p.target || '?') + ' ' + (p.success ? 'OK ' + p.duration_ms + ' ms' : p.timed_out ? 'timeout' : p.error || 'failed'); }).join('; ')].join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify(facts, null, 2); })
	])]);
	var outageDetails = E('details', {}, [E('summary', {}, _('Outage history (%d retained)').format(incidents.length)), incidents.length ? E('table', { 'class': 'table wanguard-table' }, outageTableRows) : E('p', {}, _('No confirmed outages are available for this period.')),
		copyControl(_('Copy outage history'), function() { return incidents.map(function(i) { return [localTime(i.started_at_ms), i.recovered ? localTime(i.ended_at_ms) : _('active'), durationText(i.observed_duration_seconds), i.diagnosis || _('unknown')].join(' — '); }).join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify(incidents, null, 2); })
	]);
	var historyControls = overview.querySelector('.wanguard-history-controls');
	if (historyControls)
		historyControls.parentNode.removeChild(historyControls);
	var monitoringControls = status.monitor_enabled ? E('details', { 'class': 'wanguard-monitor-controls' }, [
		E('summary', {}, _('Monitoring controls')),
		!status.paused ? pauseControls : null,
		historyControls
	]) : null;

	return E('div', { 'class': 'cbi-section wanguard-status-root wanguard-ui' }, [E('style', {}, wanguardUI.styles()), overview, analysis, outageDetails, diagnostics, monitoringControls]);
}

return view.extend({
	load: function() { return Promise.all([uci.load('wanguard'), safeCall(callStatus, null), safeCall(callHistory, { events: [] }), safeCall(callArpLog, { records: [] })]); },
	render: function(data) {
		var m = new form.Map('wanguard', _('WAN connection monitor'));
		var s = m.section(form.TypedSection, 'monitor', _('Settings'));
		s.anonymous = true;
		s.addremove = false;
		s.tab('monitoring', _('Monitoring'));
		s.tab('recovery', _('Recovery'));
		s.tab('history', _('History'));
		s.tab('arp', _('ARP keepalive'));
		function targeted(option, section, name) {
			option.uciconfig = 'wanguard';
			option.ucisection = section;
			if (name) option.ucioption = name;
			return option;
		}
		function add(tab, type, option, title, section, description) {
			var field = s.taboption(tab, type, option, title);
			if (section && section !== 'main') targeted(field, section);
			if (description) field.description = description;
			return field;
		}
		function dynamicUnitHint(field, kind) {
			var render = field.renderWidget;
			function hint(value) {
				if (value == null || value === '' || !/^\d+$/.test(String(value))) return '';
				var n = Number(value);
				if (!Number.isFinite(n)) return '';
				if (kind === 'seconds') return n >= 60 ? _('Equivalent to %s.').format(durationText(n)) : '';
				if (n < 1024) return '';
				var units = ['B','KiB','MiB','GiB'], i = 0;
				while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
				return _('Equivalent to %s %s.').format(Number.isInteger(n) ? String(n) : n.toFixed(1), units[i]);
			}
			field.renderWidget = function(sectionId, index, value) {
				var widget = render.call(this, sectionId, index, value);
				field.description = hint(value);
				var input = widget && (widget.matches && widget.matches('input') ? widget : widget.querySelector && widget.querySelector('input'));
				if (input) input.addEventListener('input', function() {
					var row = input.closest && input.closest('.cbi-value');
					var desc = row && row.querySelector('.cbi-value-description');
					if (desc) desc.textContent = hint(input.value);
				});
				return widget;
			};
		}
		var enableMonitoring=add('monitoring', form.Flag, 'enabled', _('Enable monitoring'));
		enableMonitoring.description=_('Disabling monitoring does not stop the Wanguard daemon. ARP keepalive operates independently according to its configured mode.');
		add('monitoring', form.Value, 'interface', _('Logical WAN interface'));
		[
			['startup_grace',_('Soft start grace period (seconds)'),0,1800],
			['interval',_('Check interval (seconds)'),2,3600],
			['failure_threshold',_('Failures to confirm outage'),1,20],
			['recovery_threshold',_('Successes to confirm recovery'),1,20],
			['timeout',_('Probe timeout (seconds)'),1,30]
		].forEach(function(x) {
			var o=add('monitoring',form.Value,x[0],x[1]);
			o.datatype='range('+x[2]+','+x[3]+')';
			if (['startup_grace','interval','timeout'].indexOf(x[0]) >= 0) dynamicUnitHint(o, 'seconds');
		});
		add('monitoring',form.DynamicList,'ping_targets',_('Independent ping targets')).datatype='ip4addr';
		add('monitoring',form.Value,'dns_name',_('DNS test name'));
		add('monitoring',form.Value,'local_dns_server',_('Local DNS server'));
		add('monitoring',form.DynamicList,'dns_servers',_('External DNS servers')).datatype='ip4addr';
		var action=add('recovery',form.ListValue,'action',_('Recovery action'),'policy');
		action.value('none',_('Monitor only')); action.value('ifdown_ifup',_('Restart WAN interface')); action.value('reboot',_('Reboot router'));
		var recoveryValues=[
			['minimum_outage',_('Minimum outage before action (seconds)'),30,86400],
			['max_attempts',_('Maximum attempts per outage'),0,10],
			['cooldown',_('Cooldown between actions (seconds)'),60,86400],
			['verification_timeout',_('Recovery verification timeout (seconds)'),30,900]
		];
		recoveryValues.forEach(function(x){var o=add('recovery',form.Value,x[0],x[1],'policy');o.datatype='range('+x[2]+','+x[3]+')';if(x[0]!=='max_attempts')dynamicUnitHint(o,'seconds');o.retain=true;o.depends('action','ifdown_ifup');o.depends('action','reboot');});
		var dnsRecovery=add('recovery',form.Flag,'on_dns_failure',_('Allow recovery actions for DNS-only failures'),'policy'); dnsRecovery.retain=true; dnsRecovery.depends('action','ifdown_ifup'); dnsRecovery.depends('action','reboot');
		var alertHeading=add('recovery',form.DummyValue,'_local_alert_heading','');
		alertHeading.cfgvalue=function(){return '';};
		alertHeading.renderWidget=function(){return E('div',{'class':'wanguard-local-alert-heading'},[E('hr',{}),E('h4',{},_('Local alert'))]);};
		var speaker=add('recovery',form.Flag,'_pcspeaker',_('Use PC speaker when WAN outage is confirmed'),'local');
		speaker.ucioption='pcspeaker';
		var maxEvents=add('history',form.Value,'max_events',_('In-memory events per session'),'limits'); maxEvents.datatype='range(10,1000)';
		var persistentPath=add('history',form.Value,'persistent_path',_('Persistent event file path'),'limits');
		persistentPath.description=_('Leave empty for memory-only history. The directory must already exist and be writable.');
		var persistentEvents=add('history',form.Value,'persistent_max_events',_('Maximum persistent events'),'limits'); persistentEvents.datatype='range(10,5000)';
		var persistentBytes=add('history',form.Value,'persistent_max_bytes',_('Maximum persistent file size (bytes)'),'limits');
		persistentBytes.datatype='range(4096,4194304)'; dynamicUnitHint(persistentBytes,'bytes');
		var mode=add('arp',form.ListValue,'mode',_('Mode'),'keepalive');
		mode.value('disabled',_('Disabled')); mode.value('automatic',_('Automatic')); mode.value('always',_('Always'));
		mode.description=_('ARP confirms local gateway reachability only; it does not establish internet availability.');
		var interval=add('arp',form.Value,'arp_request_interval',_('Request interval (seconds)'),'keepalive'); interval.ucioption='interval'; interval.datatype='range(1,3600)'; interval.description=_('Interval between keepalive cycles.');
		interval.retain=true; interval.depends('mode','automatic'); interval.depends('mode','always');
		var requests=add('arp',form.ListValue,'requests_per_cycle',_('Requests per cycle'),'keepalive');
		[1,2,3,4,5].forEach(function(n){requests.value(String(n),String(n));}); requests.default='1';
		requests.description=_('Number of ARP requests sent during each keepalive cycle. Default: 1.');
		requests.retain=true; requests.depends('mode','automatic'); requests.depends('mode','always');
		var hold=add('arp',form.Value,'automatic_hold',_('Automatic maintenance after outage (seconds)'),'keepalive'); hold.datatype='range(60,86400)'; dynamicUnitHint(hold,'seconds'); hold.retain=true; hold.depends('mode','automatic');
		var logLevel=add('arp',form.ListValue,'log_level',_('ARP diagnostic log level'),'keepalive');
		logLevel.value('off',_('Off (summary only)')); logLevel.value('anomalies',_('Anomalies (default)')); logLevel.value('full',_('Full (every request)'));
		logLevel.retain=true; logLevel.depends('mode','automatic'); logLevel.depends('mode','always');
		var logDependencies=[{mode:'automatic',log_level:'anomalies'},{mode:'automatic',log_level:'full'},{mode:'always',log_level:'anomalies'},{mode:'always',log_level:'full'}];
		var logPath=add('arp',form.Value,'log_path',_('ARP log path'),'keepalive'); logPath.retain=true; logDependencies.forEach(function(d){logPath.depends(d);});
		logPath.description=_('The backend accepts paths under /tmp or /var/log. The default uses RAM-backed /tmp.');
		var logLimit=add('arp',form.Value,'log_max_bytes',_('ARP log size limit (bytes)'),'keepalive'); logLimit.datatype='range(8192,1048576)'; logLimit.default='131072'; logLimit.retain=true; logDependencies.forEach(function(d){logLimit.depends(d);});
		dynamicUnitHint(logLimit,'bytes');
		var slow=add('arp',form.Value,'slow_threshold_ms',_('Slow ARP response threshold (ms)'),'keepalive'); slow.datatype='range(10,10000)'; slow.retain=true; logDependencies.forEach(function(d){slow.depends(d);});
		var current;
		var pausePreset=E('select',{'class':'cbi-input-select','change':function(){pauseCustom.style.display=pausePreset.value==='custom'?'':'none';}} ,[
			E('option',{'value':'300'},_('5 minutes')),E('option',{'value':'900'},_('15 minutes')),E('option',{'value':'1800','selected':'selected'},_('30 minutes')),
			E('option',{'value':'3600'},_('1 hour')),E('option',{'value':'custom'},_('Custom duration')),E('option',{'value':'0'},_('Until manually resumed'))
		]);
		var pauseCustom=E('input',{'type':'number','min':'1','max':'604800','value':'1800','class':'cbi-input-text','style':'display:none'});
		var pauseReason=E('input',{'type':'text','maxlength':'160','value':'Planned maintenance','class':'cbi-input-text'});
		var pauseMessage=E('span',{},'');
		var pauseButton=E('button',{'class':'cbi-button cbi-button-action','type':'button','click':function(){
			var duration=pausePreset.value==='custom'?parseInt(pauseCustom.value,10):parseInt(pausePreset.value,10); if(!Number.isFinite(duration)||duration<0||duration>604800||(pausePreset.value==='custom'&&duration<1)){pauseMessage.textContent=_('Duration must be between 1 and 604800 seconds for a custom pause');return;}
			callPause(duration,pauseReason.value).then(function(r){pauseMessage.textContent=r&&r.ok?_('Monitoring paused'):r.error||_('Unable to pause monitoring');});
		}},_('Pause monitoring'));
		var pauseControls=E('div',{'class':'cbi-section'},[E('h3',{},_('Operational pause')),E('p',{},[_('Duration'),': ',pausePreset,' ',pauseCustom]),E('p',{},[_('Reason'),': ',pauseReason]),E('p',{'class':'cbi-value-description'},_('The reason is recorded in the event history.')),pauseButton,' ',pauseMessage]);
		function updatePauseControls(status){var enabled=!!(status&&status.monitor_enabled);pauseControls.style.display=enabled&&!status.paused?'':'none';pauseButton.disabled=!enabled||!!status.paused;pausePreset.disabled=!enabled||!!status.paused;pauseCustom.disabled=!enabled||!!status.paused;pauseReason.disabled=!enabled||!!status.paused;pauseMessage.textContent=status?'':_('Wanguard daemon is unavailable');}
		updatePauseControls(data[1]);
		current=statusPanel(data[1],data[2].events||[],pauseControls);
		var eventList=E('div',{}), currentEvents=[], eventLimit=100;
		function eventSummary(ev) {
			var time=ev.time?localTime(Number(ev.time)*1000):_('Unknown time');
			var label=eventLabel(ev.type, ev.reason || ev.deactivation_reason || ev.activation_reason);
			var detail=eventDescription(ev);
			return [time,label,detail].filter(Boolean).join(' — ');
		}
		function summaryText(events) { return events.map(eventSummary).join('\n'); }
		function renderEvents(events, daemonAvailable) {
			while (eventList.firstChild) eventList.removeChild(eventList.firstChild);
			var allEvents=(events||[]); currentEvents=allEvents.slice(-eventLimit).reverse();
			if (!daemonAvailable) {
				currentEvents=[];
				eventList.appendChild(E('p', {'class':'cbi-value-description'}, _('Wanguard daemon is unavailable. Event history cannot be queried.')));
				return;
			}
			eventList.appendChild(E('div',{'class':'cbi-button-group'},[
				copyControl(_('Copy'),function(){return summaryText(currentEvents);}), ' ',
				copyControl(_('Copy JSON'),function(){return JSON.stringify(events||[],null,2);})
			]));
			var previousDate = null;
			currentEvents.forEach(function(ev) {
				var milliseconds = ev.time ? Number(ev.time) * 1000 : 0;
				var dateKey = milliseconds ? localDate(milliseconds) : _('Unknown date');
				if (dateKey !== previousDate) {
					eventList.appendChild(E('h4', {'class':'wanguard-event-date'}, dateKey));
					previousDate = dateKey;
				}
				var stamp=milliseconds?localClock(milliseconds):_('Unknown time');
				var label=eventLabel(ev.type,ev.reason||ev.deactivation_reason||ev.activation_reason);
				var detail=eventDescription(ev), fields=eventDetailFields(ev), hasDetails=fields.length>0;
				var key=[ev.type||'event',ev.time||ev.time_ms||'',ev.detail||''].join(':');
				var lineParts=[E('span',{'class':'wanguard-event-time'},stamp),
					E('div',{},[E('span',{'class':'wanguard-event-title'},label),detail?E('span',{'class':'wanguard-event-summary'},detail):null])];
				if (hasDetails) lineParts.push(E('span',{'class':'wanguard-event-disclosure-icon','aria-hidden':'true'},'›'));
				var line=E('div',{'class':'wanguard-event-line'},lineParts);
				if(hasDetails) {
					var pairs=[];
					fields.forEach(function(pair){pairs.push(E('dt',{},pair[0]),E('dd',{},pair[1]));});
					var description=eventSummary(ev);
					var expanded=[line,E('dl',{'class':'wanguard-event-details'},pairs),E('div',{'class':'cbi-button-group'},[
						copyControl(_('Copy event'),function(){return description+'\n'+fields.map(function(pair){return pair[0]+': '+pair[1];}).join('\n');}), ' ',
						copyControl(_('Copy JSON'),function(){return JSON.stringify(ev,null,2);})
					])];
					eventList.appendChild(E('details',{'class':'wanguard-event-row','data-preserve-key':key},[
						E('summary',{'class':'wanguard-event-disclosure'},line), E('div',{},expanded.slice(1))
					]));
				} else {
					eventList.appendChild(E('div',{'class':'wanguard-event-row'},[line]));
				}
			});
			if (currentEvents.length < allEvents.length) eventList.appendChild(E('button',{'class':'cbi-button cbi-button-neutral','type':'button','click':function(){eventLimit=Math.min(allEvents.length,eventLimit+100);renderEvents(events||[]);}},_('Show 100 more events')));
		}
		renderEvents(data[2].events||[], !!data[1]);
		var history=E('div',{'class':'cbi-section wanguard-events wanguard-ui'},[E('h3',{},_('Recent events')),eventList]);
		var arpPanel=E('div',{'class':'cbi-section wanguard-arp-panel wanguard-ui'});
		var openArpRows = Object.create(null), arpLimit = 50;
		function renderArp(status, log, events) {
			while (arpPanel.firstChild) arpPanel.removeChild(arpPanel.firstChild);
			arpPanel.appendChild(E('h3',{},_('ARP keepalive')));
			arpPanel.appendChild(E('style',{},wanguardUI.styles()));
			if (!status) {
				arpPanel.appendChild(E('p', {'class':'cbi-value-description'}, _('Wanguard daemon is unavailable. ARP status and log cannot be queried.')));
				return;
			}
			var a=status&&status.arp_keepalive||{};
			var logData=log&&Array.isArray(log.records)?log.records:[];
			var entries=Number(a.requests_per_cycle||1)>1 ? wanguardUI.groupArpCycles(logData.slice().reverse(),a.requests_per_cycle) : logData.slice().reverse();
			var shown=entries.slice(0,arpLimit);
			arpPanel.appendChild(E('div',{'class':'wanguard-arp-heading'},[
			E('div',{},[E('div',{'class':'wanguard-meta-label'},_('Configured mode')),E('strong',{},modeLabel(a.configured_mode||a.mode))]),
				E('div',{},[E('div',{'class':'wanguard-meta-label'},_('Current activity')),wanguardUI.stateBadge(a.active? _('Active'):stateLabel(a.state||'inactive'),a.active?'active':a.state||'inactive')]),
				E('div',{},[E('div',{'class':'wanguard-meta-label'},_('Activation reason')),E('span',{},a.active?reasonText(a.activation_reason||'unknown'):reasonText(a.reason||'unknown'))])
			]));
			arpPanel.appendChild(E('div',{'class':'wanguard-arp-context'},[
				E('span',{},[_('Interface: '),a.device||_('Unknown')]),
				E('span',{},[_('Source: '),a.source_ipv4||_('Unknown')]),
				E('span',{},[_('Gateway: '),a.gateway_ipv4||_('Unknown')]),
				E('span',{},[_('Interval: '),durationText(a.interval_seconds||0)]),
				E('span',{},[_('Requests per cycle: '),String(Number(a.requests_per_cycle||1))])
			]));
			var replies=Number(a.responses_received||0), requestsSent=Number(a.requests_sent||0);
			var responseRate=requestsSent?((replies/requestsSent)*100):null;
			arpPanel.appendChild(E('div',{'class':'wanguard-kpi-grid'},[
				wanguardUI.kpi(_('Requests sent'),String(requestsSent),_('Current daemon session')),
				wanguardUI.kpi(_('Replies'),String(replies)),
				wanguardUI.kpi(_('Response rate'),responseRate==null?_('No requests yet'):percentText(responseRate)),
				wanguardUI.kpi(_('Timeouts'),String(a.timeouts||0)),
				wanguardUI.kpi(_('Errors'),String(a.errors||0)),
				wanguardUI.kpi(_('Average RTT'),a.rtt_sample_count?rttText(a.average_rtt_ms):_('No samples yet'),a.rtt_sample_count?_('%d recent replies').format(a.rtt_window_samples||0):null)
			]));
			if (a.rtt_sample_count) arpPanel.appendChild(E('p',{'class':'cbi-value-description'},_('Recent RTT range: %s to %s; median %s and p95 %s.').format(rttText(a.minimum_rtt_ms),rttText(a.maximum_rtt_ms),rttText(a.median_rtt_ms),rttText(a.p95_rtt_ms))));
			if (a.last_error) arpPanel.appendChild(E('p',{'class':'alert-message'},[E('strong',{},_('Keepalive error: ')),a.last_error]));
			arpPanel.appendChild(E('p',{'class':'cbi-value-description'},_('Counters and RTT samples cover the current daemon session. ARP replies show local gateway reachability only.')));
			var summaryLines=[
				'Wanguard ARP keepalive summary','Mode: '+modeLabel(a.configured_mode||a.mode),'Activity: '+(a.active?'Active':a.state||'Inactive'),
				'Reason: '+reasonText(a.active?a.activation_reason:a.reason),'Interface: '+(a.device||'unknown'),
				'Source: '+(a.source_ipv4||'unknown'),'Gateway: '+(a.gateway_ipv4||'unknown'),'Interval: '+durationText(a.interval_seconds||0),
				'Requests per cycle: '+(a.requests_per_cycle||1),'Session requests / replies / timeouts / errors: '+[requestsSent,replies,a.timeouts||0,a.errors||0].join(' / '),
				'Average RTT: '+(a.rtt_sample_count?rttText(a.average_rtt_ms):'not available')
			].join('\n');
			arpPanel.appendChild(E('div',{'class':'cbi-button-group'},[
				copyControl(_('Copy summary'),function(){return summaryLines;}),' ',
				copyControl(_('Copy JSON'),function(){return JSON.stringify({status:a,records:logData},null,2);}), ' ',
				E('button',{'class':'cbi-button cbi-button-neutral','type':'button','click':function(){var blob=new Blob([JSON.stringify(logData,null,2)+'\n'],{type:'application/json'});var link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='wanguard-arp-log.json';link.click();setTimeout(function(){URL.revokeObjectURL(link.href);},0);}},_('Export JSON'))
			]));
			arpPanel.appendChild(E('h4',{},_('Recent ARP log')));
			arpPanel.appendChild(E('p',{'class':'cbi-value-description'},_('Showing %d recent entries; %d raw records are retained.').format(shown.length,logData.length)));
			var rows=[E('tr',{},[E('th',{},_('Time')),E('th',{},_('Event')),E('th',{},_('Result')),E('th',{},_('RTT'))])];
			shown.forEach(function(rec,index){
				var stamp=Number(rec.ended_at_ms||rec.sent_at_ms||rec.time_ms||rec.response_at_ms||rec.started_at_ms||0);
				var type=rec.event||'', key=String(rec.cycle_id||rec.sequence||rec.time_ms||rec.sent_at_ms||index);
				var isCycle=type==='arp_cycle'||type==='arp_cycle_interrupted';
				var children=Array.isArray(rec.children)?rec.children.slice().sort(function(x,y){return Number(x.cycle_index||x.sequence||0)-Number(y.cycle_index||y.sequence||0);}):[];
				var expected=Number(rec.requests_expected||a.requests_per_cycle||1);
				var attempted=rec.requests_attempted!=null?Number(rec.requests_attempted):(isCycle?children.length:1);
				var sent=rec.requests_sent!=null?Number(rec.requests_sent):isCycle?children.filter(function(q){return q.event==='arp_query'&&['reply','timeout'].includes(q.result);}).length:(type==='arp_query'?1:0);
				var repliesInCycle=rec.replies!=null?Number(rec.replies):children.filter(function(q){return q.result==='reply';}).length;
				var result=humanizeLogValue(rec.result||rec.reason||rec.activation_reason||rec.deactivation_reason||rec.error||_('Recorded'));
				var eventText=isCycle?(_('ARP request cycle')):eventLabel(type,rec.reason||rec.activation_reason||rec.deactivation_reason);
				if (isCycle && attempted<expected) result=_('Incomplete retained sample');
				else if (isCycle && rec.result==='success') result=_('Success');
				else if (isCycle && rec.result==='partial') result=_('Partial');
				else if (isCycle && rec.result==='failed') result=_('Failed');
				else result=humanizeLogValue(result);
				var rtt=rec.rtt_ms>=0?rttText(rec.rtt_ms):isCycle&&rec.average_rtt_ms!=null&&Number(rec.average_rtt_ms)>=0?rttText(rec.average_rtt_ms):'—';
				var queryKinds=children.map(function(q){return q.query_type;}).filter(Boolean).filter(function(v,i,a){return a.indexOf(v)===i;});
				var kind=queryKinds.length>1?_('Mixed broadcast and unicast'):queryKinds.length?humanizeLogValue(queryKinds[0]):humanizeLogValue(rec.query_type||'');
				var details=[], detailFields=[], detailText=[];
				function add(label,value){if(value!==undefined&&value!==null&&value!==''){detailFields.push(E('dt',{},label),E('dd',{},String(value)));detailText.push(label+': '+String(value));}}
				if (isCycle) {
					add(_('Requests sent'),sent+' / '+expected+' planned');
					add(_('Records retained'),attempted+' / '+expected);
					add(_('Replies'),repliesInCycle+' / '+expected);
					add(_('Query type'),kind||_('Not available'));
					add(_('Minimum RTT'),rec.minimum_rtt_ms!=null&&Number(rec.minimum_rtt_ms)>=0?rttText(rec.minimum_rtt_ms):null);
					add(_('Average RTT'),rec.average_rtt_ms!=null&&Number(rec.average_rtt_ms)>=0?rttText(rec.average_rtt_ms):null);
					add(_('Maximum RTT'),rec.maximum_rtt_ms!=null&&Number(rec.maximum_rtt_ms)>=0?rttText(rec.maximum_rtt_ms):null);
				} else if (['activated','deactivated','target_changed','maintenance_extended','gateway_mac_changed'].includes(type)) {
					add(_('Reason'),reasonText(rec.reason||rec.activation_reason||rec.deactivation_reason));
					add(_('Previous mode'),rec.previous_mode?modeLabel(String(rec.previous_mode).toLowerCase()):null);add(_('New mode'),(rec.new_mode||rec.mode)?modeLabel(String(rec.new_mode||rec.mode).toLowerCase()):null);
					add(_('Interface'),rec.device);add(_('Source address'),rec.source_ipv4);add(_('Gateway'),rec.gateway_ipv4);
					add(_('Gateway MAC'),rec.reply_mac||rec.gateway_mac||rec.new_mac);add(_('Previous MAC'),rec.previous_mac);
				} else {
					add(_('Request'),rec.cycle_index||rec.sequence);add(_('Interface'),rec.device);add(_('Source address'),rec.source_ipv4);
					add(_('Gateway'),rec.gateway_ipv4);add(_('Reply MAC'),rec.reply_mac);add(_('Query type'),rec.query_type?humanizeLogValue(rec.query_type):null);
					add(_('Sent'),rec.sent_at_ms?localTime(Number(rec.sent_at_ms)):null);
					add(_('Reply received'),rec.response_at_ms?localTime(Number(rec.response_at_ms)):null);add(_('Error'),rec.error);
				}
				if (isCycle && children.length) {
					var childRows=[E('tr',{},[E('th',{},_('Request')),E('th',{},_('Result')),E('th',{},_('Query type')),E('th',{},_('RTT'))])];
					children.forEach(function(q){childRows.push(E('tr',{},[E('td',{},String(q.cycle_index||q.sequence||'—')),E('td',{},humanizeLogValue(q.result||q.error||_('Unknown'))),E('td',{},q.query_type?humanizeLogValue(q.query_type):_('Unknown')),E('td',{},q.rtt_ms!=null&&Number(q.rtt_ms)>=0?rttText(q.rtt_ms):'—') ]));});
					details.push(E('div',{'class':'wanguard-cycle-table'},[E('h5',{},_('Individual requests')),E('table',{'class':'table wanguard-table'},childRows)]));
				}
				if (detailFields.length) details.push(E('dl',{'class':'wanguard-arp-event-details'},detailFields));
				var canExpand=details.length>0, rowButton=E('button',{'class':'wanguard-row-toggle','type':'button','aria-expanded':String(!!openArpRows[key]),'click':function(){openArpRows[key]=!openArpRows[key];renderArp(status,log,events);}},(openArpRows[key]?'▾ ':'▸ ')+eventText);
				var eventCell=canExpand?rowButton:eventText;
				rows.push(E('tr',{},[E('td',{},stamp?localTime(stamp):_('Unknown time')),E('td',{},eventCell),E('td',{},result),E('td',{},rtt)]));
				if (canExpand && openArpRows[key]) {
						details.push(E('div',{'class':'cbi-button-group'},[
						copyControl(_('Copy event'),function(){return [stamp?localTime(stamp):_('Unknown time'),eventText,result].concat(detailText).concat(rtt==='—'?[]:[rtt]).join('\n');}), ' ',
						copyControl(_('Copy JSON'),function(){return JSON.stringify(rec.raw_records||rec.children||rec,null,2);})
					]));
					rows.push(E('tr',{'class':'wanguard-expanded-row'},[E('td',{'colspan':'4'},E('div',{'class':'wanguard-expanded-content'},details))]));
				}
			});
			arpPanel.appendChild(shown.length?E('table',{'class':'table wanguard-table'},rows):E('p',{},_('No retained ARP events for the configured log level.')));
			if (shown.length<entries.length) arpPanel.appendChild(E('button',{'class':'cbi-button cbi-button-neutral','type':'button','click':function(){arpLimit=Math.min(entries.length,arpLimit+50);renderArp(status,log,events);}},_('Show 50 more entries')));
		}

		renderArp(data[1],data[3],data[2].events||[]);
		var statusTab=E('div',{'data-tab':'status','data-tab-title':_('Status'),'data-tab-active':'true'},current);
		var historyTab=E('div',{'data-tab':'history','data-tab-title':_('Events')},history);
		var arpTab=E('div',{'data-tab':'arp','data-tab-title':_('ARP log')},arpPanel);
		var settingsTab=E('div',{'class':'wanguard-ui','data-tab':'settings','data-tab-title':_('Settings')});
		refreshWanguardView = function(){return Promise.all([safeCall(callStatus,null),safeCall(callHistory,{events:[]}),safeCall(callArpLog,{records:[]})]).then(function(v){
			var scrollTop=window.scrollY, statusOpen=captureOpenDetails(statusTab.firstChild), eventOpen=captureOpenDetails(eventList), arpOpen=captureOpenDetails(arpPanel);
			var oldStatus=statusTab.firstChild, nextStatus=statusPanel(v[0],v[1].events||[],pauseControls);
			statusTab.replaceChild(nextStatus,oldStatus);current=nextStatus;updatePauseControls(v[0]);renderEvents(v[1].events||[],!!v[0]);renderArp(v[0],v[2],v[1].events||[]);
			window.requestAnimationFrame(function(){restoreOpenDetails(nextStatus,statusOpen);restoreOpenDetails(eventList,eventOpen);restoreOpenDetails(arpPanel,arpOpen);window.scrollTo(window.scrollX,scrollTop);});
		});};
		poll.add(function(){ return refreshWanguardView(); });
		return m.render().then(function(settings){
			settingsTab.appendChild(settings);
			var tabs=E('div',{},[statusTab,historyTab,arpTab,settingsTab]);
			window.requestAnimationFrame(function(){
				if(!tabs.isConnected)
					return;
				ui.tabs.initTabGroup(tabs.children);
				var actions=tabs.parentNode.querySelector('.cbi-page-actions');
				if(actions)
					settingsTab.appendChild(actions);
			});
			return tabs;
		});
	}
});
