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
	seconds = Math.max(0, Number(seconds) || 0);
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
	value = Number(value);
	if (!Number.isFinite(value)) return _('Unknown');
	if (value < 100 && value >= 99.95) return '>99.9%';
	if (value > 0 && value < 0.05) return '<0.1%';
	return value.toFixed(1) + '%';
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
	var n = Number(milliseconds);
	if (!Number.isFinite(n)) return _('Unknown');
	return (Number.isInteger(n) ? String(n) : n.toFixed(2)) + ' ms';
}

var refreshWanguardView = null;

function captureOpenDetails(root) {
	if (!root || !root.querySelectorAll) return [];
	return Array.prototype.map.call(root.querySelectorAll('details'), function(node, index) { return [index, node.open]; });
}

function restoreOpenDetails(root, state) {
	if (!root || !root.querySelectorAll) return;
	var nodes = root.querySelectorAll('details');
	state.forEach(function(item) { if (nodes[item[0]]) nodes[item[0]].open = item[1]; });
}

function localTime(milliseconds) {
	return milliseconds ? new Date(Number(milliseconds)).toLocaleString() : _('Unknown');
}

var selectedWindow = '24h';

function humanValue(value) {
	if (value === null || value === undefined || value === '') return _('Unknown');
	if (typeof value === 'boolean') return value ? _('Yes') : _('No');
	if (Array.isArray(value)) return value.length ? _('%d items').format(value.length) : _('None');
	if (typeof value === 'object') return _('Structured details are available through Copy JSON.');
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
		connectivity_lost: _('Connectivity loss threshold reached'),
		connectivity_restored: _('Connection restored'),
		diagnosis_changed: _('Connection diagnosis changed'),
		monitor_starting: _('Monitoring started'),
		monitoring_session_started: _('New monitoring session started'),
		monitoring_history_reset: _('Monitoring history reset'),
		activated: _('ARP keepalive activated'),
		deactivated: _('ARP keepalive stopped'),
		maintenance_extended: _('ARP keepalive period extended'),
		target_changed: _('ARP target changed'),
		arp_query: _('ARP request')
	};
	var reasons = {
		confirmed_diagnostic_outage: _('after a confirmed connection outage'),
		confirmed_gateway_unreachable: _('after the gateway became unreachable'),
		automatic_maintenance_expired: _('because the automatic maintenance period ended'),
		configuration_disabled: _('because it was disabled in settings'),
		configuration_mode_changed: _('because the configured mode changed'),
		link_lost: _('because the network link was lost'),
		gateway_changed: _('because the gateway changed'),
		history_reset_while_active: _('while keepalive remained active after history reset')
	};
	var label = labels[type] || String(type || _('Event')).replace(/_/g, ' ');
	if (!reason) return label;
	return label + ' ' + (reasons[reason] || String(reason).replace(/_/g, ' '));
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

function statusPanel(status, eventHistory) {
	if (!status)
		return E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('Connection overview')),
			E('p', {}, _('Wanguard daemon is unavailable. Start the service to view live status.'))
		]);

	var state = status.state || 'starting';
	var confidence = status.confidence || 'inconclusive';
	var facts = status.checks || {};
	var allPeriodicity = status.periodicity || {};
	var periodicity = selectedWindow === 'session' ? (allPeriodicity.current_session || {}) : allPeriodicity;
	var selectedPeriodicity = periodicity;
	var coverage = status.coverage || {};
	var outages = status.diagnostic_outages || {};
	var windows = status.statistics_windows || {};
	var arpComparison = status.arp_activity_comparison || {};
	var arp = status.arp_keepalive || {};
	var selected = windows[selectedWindow] || {};
	var selectedHasMeasurements = Number(selected.actual_tracking_seconds || 0) > 0;
	var incidents = Array.isArray(outages.recent_incidents) ? outages.recent_incidents.slice(-100).reverse() : [];
	if (selectedWindow === 'session' && status.monitoring_session)
		incidents = incidents.filter(function(i) { return Number(i.started_at_ms) >= Number(status.monitoring_session.started_at_ms); });
	else if (selectedWindow !== 'all') {
		var selectedSeconds = Number(selectedWindow.replace(/[^0-9]/g, '')) * (selectedWindow.indexOf('h') >= 0 ? 3600 : selectedWindow.indexOf('d') >= 0 ? 86400 : 1);
		incidents = incidents.filter(function(i) { return Number(i.started_at_ms) >= Date.now() - selectedSeconds * 1000; });
	}
	var currentTime = status.last_check_available ? localTime(Number(status.last_check_at) * 1000) : _('No completed measurement');
	var fresh = status.last_check_available && !status.checks_stale;
	var periodicityText = selectedPeriodicity.status === 'possible_periodic_spacing' ? _('Possible repeating pattern: about %s between outages (%s variation), based on %d comparable intervals. This is preliminary and does not establish cause.').format(durationText(selectedPeriodicity.mean_seconds), percentText(selectedPeriodicity.variation_percent), selectedPeriodicity.interval_count || 0) :
		selectedPeriodicity.status === 'confirmed_regular_spacing' ? _('A repeating interval is supported by %d events: about %s, with %s variation. Timing does not establish cause.').format(selectedPeriodicity.event_count || 0, durationText(selectedPeriodicity.mean_seconds), percentText(selectedPeriodicity.variation_percent)) :
		selectedPeriodicity.status === 'preliminary_irregular_spacing' ? _('Three or more comparable outages are available, but their intervals are irregular so far.') :
		selectedPeriodicity.status === 'sufficient_samples_irregular' ? _('Enough comparable outages were observed; no stable repeating interval was found.') :
		selectedPeriodicity.status === 'conditions_not_comparable' ? _('Outages were observed, but measurement conditions changed between them. No cross-condition interval was used.') :
		_('Not enough comparable intervals for a preliminary estimate (%d / 2 intervals; %d excluded).').format(selectedPeriodicity.interval_count || 0, selectedPeriodicity.excluded_interval_count || 0);

	var selectedOutages = Number(selected.confirmed_outages || 0);
	var metrics = selectedHasMeasurements ? E('table', { 'class': 'table wanguard-table' }, [
		E('tr', {}, [E('th', {}, _('Availability')), E('td', {}, percentText(selected.connectivity_availability_percent))]),
		selectedOutages > 0 || selected.active_outage ? E('tr', {}, [E('th', {}, _('Confirmed outages')), E('td', {}, selected.confirmed_outages == null ? _('Unknown') : String(selected.confirmed_outages) + (selected.active_outage ? ' (' + _('one active') + ')' : ''))]) : E('tr', {}, [E('th', {}, _('Outages')), E('td', {}, _('None confirmed'))]),
		selectedOutages > 0 || selected.active_outage ? E('tr', {}, [E('th', {}, _('Observed downtime')), E('td', {}, selected.confirmed_downtime_seconds == null ? _('Unknown') : durationText(selected.confirmed_downtime_seconds))]) : null,
		E('tr', {}, [E('th', {}, _('Measurement coverage')), E('td', {}, percentText(selected.measurement_coverage_percent))])
	].filter(Boolean)) : E('p', { 'class': 'cbi-value-description' }, _('No measurements are available for this period yet.'));
	var overview = E('section', { 'class': 'cbi-section' }, [
		E('h3', {}, _('Connection overview')),
		E('div', { 'class': status.connectivity_lost ? 'alert-message' : 'wanguard-connection-state', 'role': 'status' }, [
			E('strong', {}, _('Connection: ')), diagnosisLabel(state)
		]),
		E('p', {}, [E('strong', {}, _('Monitoring: ')), status.paused ? _('Paused') : status.monitor_enabled ? _('Running') : _('Disabled')]),
		E('p', { 'class': 'cbi-value-description' }, fresh ? _('Latest check: %s').format(currentTime) : _('Latest check may be stale: %s').format(currentTime)),
		E('p', {}, status.reason || _('Waiting for a completed measurement.')),
		E('div', { 'class': 'cbi-value' }, [E('label', { 'class': 'cbi-value-title' }, _('Summary period')), E('div', { 'class': 'cbi-value-field' }, [
			(function() { var select = E('select', { 'change': function(ev) { selectedWindow = ev.target.value; var root = ev.target.closest('.wanguard-status-root'); if (root) root.replaceWith(statusPanel(status, eventHistory)); } }, ['1h','12h','24h','7d','session','all'].map(function(key) {
				return E('option', { 'value': key }, key === 'all' ? _('All available history') : key === 'session' ? _('Current session') : key);
			})); select.value = selectedWindow; return select; })()
		])]),
		E('p', { 'class': 'cbi-value-description' }, _('Session since %s (%s elapsed). History available since %s (%s); %s measured time in this selection. Measurement coverage applies to the available history; selected window: %s.').format(localTime(status.monitoring_session && status.monitoring_session.started_at_ms), durationText(status.monitoring_session && status.monitoring_session.elapsed_seconds), localTime(selected.available_history_since_ms || coverage.history_start_at_ms), durationText(selected.actual_tracking_seconds || 0), durationText(selected.known_state_seconds || 0), selected.window_fully_available === false ? _('partial') : _('complete'))),
		metrics,
		outages.active_outage ? E('p', { 'class': 'alert-message' }, _('Active outage: %s so far').format(durationText(outages.active_duration_seconds))) : null,
		selectedHasMeasurements && selected.confirmed_outages === 0 ? E('p', { 'class': 'cbi-value-description' }, _('No confirmed outages were recorded in this period.')) : null,
		E('p', {}, [E('strong', {}, _('ARP keepalive: ')), arp.configured_mode || arp.mode || _('Unknown'), ' / ', arp.active ? _('Active') : arp.state || _('Inactive'), ' — ', arp.active ? (arp.activation_reason || _('active')) : (arp.reason || _('not active'))]),
		copyControl(_('Copy summary'), function() { return [
			'Connection: ' + diagnosisLabel(state), 'Monitoring: ' + (status.paused ? 'paused' : status.monitor_enabled ? 'running' : 'disabled'),
			'Period: ' + selectedWindow, 'Availability: ' + percentText(selected.connectivity_availability_percent),
			'Confirmed outages: ' + (selected.confirmed_outages == null ? 'unknown' : selected.confirmed_outages),
			'Observed downtime: ' + (selected.confirmed_downtime_seconds == null ? 'unknown' : durationText(selected.confirmed_downtime_seconds)),
			'Measurement coverage: ' + percentText(selected.measurement_coverage_percent),
			'ARP keepalive: ' + (arp.configured_mode || arp.mode || 'unknown') + ' / ' + (arp.active ? 'active' : (arp.state || 'inactive'))
		].join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify({ status: status, statistics_windows: windows, events: eventHistory || [] }, null, 2); }),
		E('div', { 'class': 'wanguard-history-controls' }, [
			E('h4', {}, _('Monitoring history')),
			E('p', {}, _('Start new session keeps previous history and begins a separate session view. Reset all deletes Wanguard history and keeps its configuration and current keepalive activity.')),
			(function() { var feedback = E('span', { 'aria-live': 'polite' }, ''); return E('span', {}, [
				E('button', { 'class': 'cbi-button cbi-button-neutral', 'type': 'button', 'click': function() { callStartSession().then(function(r) { feedback.textContent = r && r.ok ? _('New monitoring session started') : (r && r.error || _('Unable to start session')); if (r && r.ok) { selectedWindow = 'session'; if (refreshWanguardView) refreshWanguardView(); } }); } }, _('Start new session')),
				' ', E('button', { 'class': 'cbi-button cbi-button-negative', 'type': 'button', 'click': function() { if (!window.confirm(_('Permanently delete all Wanguard monitoring history? Configuration and current keepalive activity will be preserved.'))) return; callResetHistory().then(function(r) { feedback.textContent = r && r.ok ? _('Monitoring history reset') : (r && r.error || _('Unable to reset history')); if (r && r.ok) { selectedWindow = 'session'; if (refreshWanguardView) refreshWanguardView(); } }); } }, _('Reset all')),
				' ', feedback
			]); })()
		])
	]);

	var analysisRows = [];
	var priorSessions = Array.isArray(status.monitoring_sessions) ? status.monitoring_sessions : [];
	if (priorSessions.length) {
		var sessionRows = [E('tr', {}, [E('th', {}, _('Started')), E('th', {}, _('Ended')), E('th', {}, _('Outages')), E('th', {}, _('Availability')), E('th', {}, _('Downtime'))])];
		priorSessions.slice().reverse().forEach(function(s) {
			var w = s.statistics || {};
			sessionRows.push(E('tr', {}, [E('td', {}, localTime(s.started_at_ms)), E('td', {}, localTime(s.ended_at_ms)),
				E('td', {}, String(w.confirmed_outages == null ? _('Unknown') : w.confirmed_outages)),
				E('td', {}, percentText(w.connectivity_availability_percent)),
				E('td', {}, w.confirmed_downtime_seconds == null ? _('Unknown') : durationText(w.confirmed_downtime_seconds))]));
		});
		analysisRows.push(E('h4', {}, _('Previous monitoring sessions')), E('table', { 'class': 'table wanguard-table' }, sessionRows));
	}
	var hasOutages = Number(selected.confirmed_outages || 0) > 0;
	var hasArpPeriods = (arp.activity_periods || []).length > 0 || !!arp.current_activity_period;
	if (hasOutages) analysisRows.push(E('p', {}, periodicityText));
	else if (!hasArpPeriods) analysisRows.push(E('p', { 'class': 'cbi-value-description' }, _('No confirmed outages in the selected period; outage pattern analysis is not needed yet.')));
	if ((outages.confirmed_outages || 0) > 0) {
		analysisRows.push(E('p', {}, [_('Outages: '), String(outages.confirmed_outages || 0), ' — ', _('recovered'), ': ', String(outages.recovered_outages || 0), ' — ', _('average completed duration'), ': ', durationText(outages.average_completed_duration_seconds)]));
		analysisRows.push(E('p', {}, [_('Typical interval: '), durationText(selectedPeriodicity.median_seconds), ' — ', _('variation'), ': ', percentText(selectedPeriodicity.variation_percent), ' — ', _('comparable intervals'), ': ', String(selectedPeriodicity.interval_count || 0), ' / ', String(selectedPeriodicity.candidate_interval_count || 0), ' — ', _('excluded'), ': ', String(selectedPeriodicity.excluded_interval_count || 0)]));
	}
	var comparisons = [[selectedWindow === 'session' ? _('Current session') : _('All outages'), selectedPeriodicity], [_('ARP passive'), allPeriodicity.arp_passive || {}], [_('ARP active'), allPeriodicity.arp_active || {}]];
	if (hasOutages) analysisRows.push(E('table', { 'class': 'table wanguard-table' }, [
		E('tr', {}, [E('th', {}, _('Conditions')), E('th', {}, _('Outages')), E('th', {}, _('Comparable intervals')), E('th', {}, _('Pattern'))])
	].concat(comparisons.map(function(item) {
		var p = item[1];
		return E('tr', {}, [E('td', {}, item[0]), E('td', {}, String(p.event_count || 0)), E('td', {}, String(p.interval_count || 0) + ' / ' + String(p.candidate_interval_count || 0)), E('td', {}, p.status || _('Unknown'))]);
	}))));
	if (hasOutages && selectedHasMeasurements) {
		analysisRows.push(E('h4', {}, _('Availability history')));
		analysisRows.push(wanguardUI.availabilityTableRows(windows, durationText, _));
	}
	var hasArpEvidence = hasArpPeriods || arp.active || Number(arp.requests_sent || 0) > 0 || Number(arp.rtt_sample_count || 0) > 0;
	if (hasArpEvidence) {
		analysisRows.push(E('h4', {}, _('ARP keepalive')));
		analysisRows.push(E('p', {}, [_('Mode and activity: '), arp.configured_mode || arp.mode || _('unknown'), ' / ', arp.active ? _('active') : arp.state || _('inactive'), ' — ', arp.active ? (arp.activation_reason || _('reason unavailable')) : (arp.reason || _('no current activation'))]));
		analysisRows.push(E('p', {}, [_('Requests / replies / timeouts / errors: '), String(arp.requests_sent || 0), ' / ', String(arp.responses_received || 0), ' / ', String(arp.timeouts || 0), ' / ', String(arp.errors || 0)]));
		if (Number(arp.rtt_sample_count || 0) > 0)
			analysisRows.push(E('p', {}, [_('Gateway response time: '), _('latest %s, median %s, p95 %s from %d recent replies').format(arp.last_rtt_ms + ' ms', arp.median_rtt_ms + ' ms', arp.p95_rtt_ms + ' ms', arp.rtt_window_samples || 0)]));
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
	if (hasArpPeriods || hasOutages) analysisRows.push(E('table', { 'class': 'table wanguard-table' }, arpComparisonRows), E('p', {'class':'cbi-value-description'}, _('* Outage starts are counted from the bounded retained incident sample. Time, downtime and coverage come from persisted ARP-context coverage; correlation does not prove a causal effect.')));
	analysisRows.push(copyControl(_('Copy operator report'), function() {
		var selectedIncidents = incidents.slice().reverse().filter(function(i) {
			if (selectedWindow === 'session' && status.monitoring_session) return Number(i.started_at_ms) >= Number(status.monitoring_session.started_at_ms);
			if (selectedWindow === 'all') return true;
			var seconds = Number(selectedWindow.replace(/[^0-9]/g, '')) * (selectedWindow.indexOf('h') >= 0 ? 3600 : selectedWindow.indexOf('d') >= 0 ? 86400 : 1);
			return Number(i.started_at_ms) >= Date.now() - seconds * 1000;
		});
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
		var lines = [
			'Wanguard WAN Diagnostic Report',
			'Monitoring session began: ' + (status.started_at ? new Date(Number(status.started_at) * 1000).toLocaleString() : 'unknown'),
			'Latest measurement: ' + currentTime + '; session elapsed: ' + durationText(status.uptime_seconds || 0),
			'Selected period: ' + selectedWindow + '; observed monitoring time: ' + (selected.actual_tracking_seconds == null ? 'unknown' : durationText(selected.actual_tracking_seconds)),
			'Available history since: ' + localTime(selected.available_history_since_ms || status.monitoring_session && status.monitoring_session.started_at_ms),
			'Available history: ' + durationText(selected.actual_tracking_seconds || 0) + '; measured: ' + durationText(selected.known_state_seconds || 0) + '; unknown: ' + (selected.unknown_or_unmeasured_seconds == null ? 'unknown' : durationText(selected.unknown_or_unmeasured_seconds)),
			'Measurement coverage: ' + percentText(selected.measurement_coverage_percent) + ' of available tracked history; selected window fully available: ' + (selected.window_fully_available ? 'yes' : 'no'),
			'Confirmed outages: ' + (selected.confirmed_outages == null ? 'unknown' : selected.confirmed_outages) + '; recovered: ' + (selected.recovered_outages == null ? 'unknown' : selected.recovered_outages),
			'Observed downtime: ' + (selected.confirmed_downtime_seconds == null ? 'unknown' : durationText(selected.confirmed_downtime_seconds)) + '; availability: ' + percentText(selected.connectivity_availability_percent),
			'Periodicity: ' + periodicityText + ' Comparable intervals: ' + (selectedPeriodicity.interval_count || 0) + ' / ' + (selectedPeriodicity.candidate_interval_count || 0) + '; excluded: ' + (selectedPeriodicity.excluded_interval_count || 0) + '.',
			'Excluded interval reasons: ' + ((selectedPeriodicity.excluded_interval_reasons || []).length ? selectedPeriodicity.excluded_interval_reasons.join(', ') : 'none'),
			'ARP keepalive: ' + (arp.configured_mode || arp.mode || 'unknown') + ' / ' + (arp.active ? 'active' : (arp.state || 'inactive')) + '; current reason: ' + (arp.active ? (arp.activation_reason || 'unknown') : (arp.reason || 'none')),
			'ARP requests/replies/timeouts/errors: ' + [arp.requests_sent || 0, arp.responses_received || 0, arp.timeouts || 0, arp.errors || 0].join('/') + '; response RTT median/p95: ' + (arp.rtt_sample_count ? arp.median_rtt_ms + '/' + arp.p95_rtt_ms + ' ms' : 'no samples'),
			'ARP active/passive comparison: ' + ['active','passive'].map(function(key) { var c=arpComparison[key]||{}; return key + (c.tracked_seconds>0 ? ' '+durationText(c.measured_seconds)+' measured, '+(c.retained_outage_starts||0)+' retained outage starts, '+durationText(c.confirmed_downtime_seconds)+' downtime, '+percentText(c.availability_percent)+' availability' : ' no measured period'); }).join('; '),
			'Outage incidents:'
		];
		selectedIncidents.forEach(function(i) {
			lines.push('  ' + localTime(i.started_at_ms) + ' — ' + (i.recovered ? localTime(i.ended_at_ms) : 'recovery not observed') + '; ' + durationText(i.observed_duration_seconds) + '; ' + String(i.diagnosis || 'unknown').replace(/_/g, ' '));
			var startEvent = starts.find(function(e) { return String(e.detail || '').indexOf(String(i.id)) >= 0 || Math.abs(Number(e.time || 0) * 1000 - Number(i.started_at_ms || 0)) < 2000; });
			if (startEvent) lines.push('    Observed: ' + evidence(startEvent));
		});
		(arp.activity_periods || []).forEach(function(p) { lines.push('ARP activity: ' + localTime(p.started_at_ms) + ' — ' + localTime(p.ended_at_ms) + '; mode ' + (p.mode || 'unknown') + '; reason ' + (p.activation_reason || 'unknown') + '; requests/replies/timeouts/errors ' + [p.requests_sent || 0,p.responses_received || 0,p.timeouts || 0,p.errors || 0].join('/')); });
		if (arp.current_activity_period) lines.push('ARP activity currently open since ' + localTime(arp.current_activity_period.started_at_ms) + '; ' + (arp.current_activity_period.requests_sent || 0) + ' requests, ' + (arp.current_activity_period.responses_received || 0) + ' replies.');
		lines.push('These are measurements and time correlations. They do not prove fault location or causality.');
		return lines.join('\n');
	}));
	analysisRows.push(' ');
	analysisRows.push(copyControl(_('Copy analysis'), function() { return [periodicityText,
			'Outages: ' + (outages.confirmed_outages == null ? 'unknown' : outages.confirmed_outages) + '; recovered: ' + (outages.recovered_outages == null ? 'unknown' : outages.recovered_outages),
			'Observed downtime: ' + (outages.total_observed_downtime_seconds == null ? 'unknown' : durationText(outages.total_observed_downtime_seconds)),
			'Availability: ' + percentText(selected.connectivity_availability_percent),
			'ARP: ' + (arp.configured_mode || arp.mode || 'unknown') + ' / ' + (arp.active ? 'active' : (arp.state || 'inactive')),
			'ARP RTT: ' + (arp.rtt_sample_count ? 'median ' + arp.median_rtt_ms + ' ms, p95 ' + arp.p95_rtt_ms + ' ms from ' + arp.rtt_window_samples + ' samples' : 'no samples')
		].join('\n'); }));
	analysisRows.push(' ');
	analysisRows.push(copyControl(_('Copy JSON'), function() { return JSON.stringify({ periodicity: periodicity, outages: outages, windows: windows, arp_keepalive: arp }, null, 2); }));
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
		E('p', {}, [_('Last completed check: '), currentTime, ' — ', status.last_check_diagnosis || _('unknown'), ' — ', confidence]),
		diagnosticTables.length ? diagnosticTables : E('p', {}, _('No measurement details available.')),
		copyControl(_('Copy diagnostics'), function() { return ['Interface: ' + (facts.l3_device || 'unknown'), 'Physical link: ' + (facts.physical_carrier_known ? facts.physical_carrier ? 'connected' : 'disconnected' : 'unknown'), 'IPv4: ' + (addresses || 'unavailable'), 'Gateway: ' + (facts.gateway || 'unavailable'), 'ICMP: ' + (facts.ping_tests || []).map(function(p) { return (p.target || '?') + ' ' + (p.success ? 'OK ' + p.duration_ms + ' ms' : p.timed_out ? 'timeout' : p.error || 'failed'); }).join('; '), 'DNS: ' + (facts.dns_tests || []).map(function(p) { return (p.target || '?') + ' ' + (p.success ? 'OK ' + p.duration_ms + ' ms' : p.timed_out ? 'timeout' : p.error || 'failed'); }).join('; ')].join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify(facts, null, 2); })
	])]);
	var outageDetails = E('details', {}, [E('summary', {}, _('Outage history (%d retained)').format(incidents.length)), incidents.length ? E('table', { 'class': 'table wanguard-table' }, outageTableRows) : E('p', {}, _('No confirmed outages are available for this period.')),
		copyControl(_('Copy outage history'), function() { return incidents.map(function(i) { return [localTime(i.started_at_ms), i.recovered ? localTime(i.ended_at_ms) : _('active'), durationText(i.observed_duration_seconds), i.diagnosis || _('unknown')].join(' — '); }).join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify(incidents, null, 2); })
	]);
	var eventRows = (eventHistory || []).slice(-100).reverse().map(function(ev) {
		var stamp = ev.time ? new Date(Number(ev.time) * 1000).toLocaleString() : _('Unknown time');
		return E('tr', {}, [E('td', {}, stamp), E('td', {}, eventLabel(ev.type, ev.reason || ev.activation_reason || ev.deactivation_reason)), E('td', {}, humanValue(ev.diagnosis || ev.detail || _('No additional summary')))]);
	});
	var eventDetails = E('details', {}, [E('summary', {}, _('Recent events (%d shown)').format(eventRows.length)), eventRows.length ? E('table', { 'class': 'table wanguard-table' }, [E('tr', {}, [E('th', {}, _('Time')), E('th', {}, _('Event')), E('th', {}, _('Summary'))])].concat(eventRows)) : E('p', {}, _('No recent events.')),
		copyControl(_('Copy event summary'), function() { return (eventHistory || []).slice(-100).map(function(ev) { return (ev.time ? new Date(Number(ev.time) * 1000).toLocaleString() : _('Unknown time')) + ' — ' + eventLabel(ev.type, ev.reason || ev.activation_reason || ev.deactivation_reason) + ' — ' + humanValue(ev.diagnosis || ev.detail || ''); }).join('\n'); }), ' ',
		copyControl(_('Copy JSON'), function() { return JSON.stringify(eventHistory || [], null, 2); })
	]);
	var arpDetails = E('details', {}, [E('summary', {}, _('ARP measurements and events')), copyControl(_('Copy ARP summary'), function() { return ['Mode: ' + (arp.configured_mode || arp.mode || 'unknown'), 'Runtime: ' + (arp.active ? 'active' : (arp.state || 'inactive')), 'Reason: ' + (arp.active ? (arp.activation_reason || '') : (arp.reason || '')), 'Interface: ' + (arp.device || 'unknown'), 'Source / gateway: ' + (arp.source_ipv4 || 'unknown') + ' / ' + (arp.gateway_ipv4 || 'unknown'), 'Requests / replies / timeouts / errors: ' + [arp.requests_sent || 0, arp.responses_received || 0, arp.timeouts || 0, arp.errors || 0].join(' / ')].join('\n'); }), ' ', copyControl(_('Copy JSON'), function() { return JSON.stringify(arp, null, 2); }), E('p', {}, [_('Recent RTT: '), arp.rtt_sample_count ? (arp.minimum_rtt_ms + '–' + arp.maximum_rtt_ms + ' ms; mean ' + Number(arp.average_rtt_ms).toFixed(2) + ' ms; median ' + arp.median_rtt_ms + ' ms; p95 ' + arp.p95_rtt_ms + ' ms across ' + (arp.rtt_window_samples || 0) + ' samples') : _('No samples')])]);

	return E('div', { 'class': 'cbi-section wanguard-status-root' }, [E('style', {}, '.wanguard-status-root .wanguard-table th,.wanguard-status-root .wanguard-table td{text-align:left}.wanguard-status-root .wanguard-table th{white-space:nowrap}.wanguard-status-root .wanguard-connection-state{font-size:1.25em;margin:.4em 0}.wanguard-history-controls{margin-top:1em;padding-top:.7em;border-top:1px solid var(--border-color,#ccc)}@media(max-width:600px){.wanguard-status-root .wanguard-table th{white-space:normal}.wanguard-status-root .wanguard-table{display:block;overflow-x:auto}}'), overview, analysis, outageDetails, diagnostics, eventDetails, arpDetails]);
}

return view.extend({
	load: function() { return Promise.all([uci.load('wanguard'), safeCall(callStatus, null), safeCall(callHistory, { events: [] }), safeCall(callArpLog, { records: [] })]); },
	render: function(data) {
		var m = new form.Map('wanguard', _('WAN connection monitor'));
		var s = m.section(form.TypedSection, 'monitor', _('Monitoring'));
		s.anonymous = true;
		[['enabled',_('Enabled'),form.Flag],['interface',_('Logical WAN interface'),form.Value],['startup_grace',_('Soft start grace period (seconds)'),form.Value],['interval',_('Check interval (seconds)'),form.Value],['failure_threshold',_('Failures to confirm outage'),form.Value],['recovery_threshold',_('Successes to confirm recovery'),form.Value],['timeout',_('Probe timeout (seconds)'),form.Value],['ping_targets',_('Independent ping targets'),form.DynamicList],['dns_name',_('DNS test name'),form.Value],['local_dns_server',_('Local DNS server'),form.Value],['dns_servers',_('External DNS servers'),form.DynamicList]].forEach(function(x) { var o=s.option(x[2],x[0],x[1]); if (x[0] === 'interval') o.datatype='range(2,3600)'; else if (x[0] === 'startup_grace') o.datatype='range(0,1800)'; else if (x[0] === 'timeout') o.datatype='range(1,30)'; else if (['failure_threshold','recovery_threshold'].indexOf(x[0]) >= 0) o.datatype='range(1,20)'; else if (['ping_targets','dns_servers'].indexOf(x[0]) >= 0) o.datatype='ip4addr'; });
		var r=m.section(form.TypedSection,'recovery',_('Recovery policy')); r.anonymous=true;
		var a=r.option(form.ListValue,'action',_('Action')); a.value('none',_('Monitor only')); a.value('ifdown_ifup',_('Restart WAN interface')); a.value('reboot',_('Reboot router'));
		r.option(form.Flag,'on_dns_failure',_('Allow recovery actions for DNS-only failures'));
		[['minimum_outage',_('Minimum outage before action'),30,86400],['max_attempts',_('Maximum attempts per outage'),0,10],['cooldown',_('Cooldown between actions'),60,86400],['verification_timeout',_('Recovery verification timeout (seconds)'),30,900]].forEach(function(x){var o=r.option(form.Value,x[0],x[1]);o.datatype='range('+x[2]+','+x[3]+')';});
		var al=m.section(form.TypedSection,'alert',_('Local alert')); al.anonymous=true; al.option(form.Flag,'pcspeaker',_('Use PC speaker when WAN outage is confirmed'));
		var h=m.section(form.TypedSection,'history',_('Event history')); h.anonymous=true;
		h.option(form.Value,'max_events',_('In-memory events per session')).datatype='range(10,1000)';
		var hp=h.option(form.Value,'persistent_path',_('Persistent event file path'));
		hp.description=_('Leave empty to keep history in memory only. Use an existing directory on RAM storage or persistent storage.');
		var he=h.option(form.Value,'persistent_max_events',_('Maximum persistent events')); he.datatype='range(10,5000)';
		var hb=h.option(form.Value,'persistent_max_bytes',_('Maximum persistent file size (bytes)')); hb.datatype='range(4096,4194304)';
		var ak=m.section(form.TypedSection,'arp_keepalive',_('ARP keepalive')); ak.anonymous=true;
		ak.addremove=false;
		var mode=ak.option(form.ListValue,'mode',_('Mode'));
		mode.value('disabled',_('Disabled')); mode.value('automatic',_('Automatic')); mode.value('always',_('Always'));
		mode.description=_('ARP confirms local gateway reachability only; it does not establish internet availability.');
		var ai=ak.option(form.Value,'interval',_('Request interval (seconds)')); ai.datatype='range(1,3600)'; ai.depends('mode','automatic'); ai.depends('mode','always');
		var ah=ak.option(form.Value,'automatic_hold',_('Automatic maintenance after outage (seconds)')); ah.datatype='range(60,86400)'; ah.depends('mode','automatic');
		var alog=ak.option(form.ListValue,'log_level',_('ARP diagnostic log level'));
		alog.value('off',_('Off (summary only)')); alog.value('anomalies',_('Anomalies (default)')); alog.value('full',_('Full (every request)'));
		alog.depends('mode','automatic'); alog.depends('mode','always');
		var logDependencies=[{mode:'automatic',log_level:'anomalies'},{mode:'automatic',log_level:'full'},{mode:'always',log_level:'anomalies'},{mode:'always',log_level:'full'}];
		var ap=ak.option(form.Value,'log_path',_('ARP log path')); logDependencies.forEach(function(d){ap.depends(d);});
		ap.description=_('The backend only accepts paths under /tmp or /var/log. The default uses RAM-backed /tmp.');
		var ab=ak.option(form.Value,'log_max_bytes',_('ARP log size limit (bytes)')); ab.datatype='range(8192,1048576)'; logDependencies.forEach(function(d){ab.depends(d);});
		var ast=ak.option(form.Value,'slow_threshold_ms',_('Slow ARP response threshold (ms)')); ast.datatype='range(10,10000)'; logDependencies.forEach(function(d){ast.depends(d);});
		var current=statusPanel(data[1],data[2].events||[]);
		var pauseDuration=E('input',{'type':'number','min':'0','max':'604800','value':'0','class':'cbi-input-text'});
		var pauseReason=E('input',{'type':'text','maxlength':'160','value':'Planned maintenance','class':'cbi-input-text'});
		var pauseMessage=E('span',{},'');
		var pauseButton=E('button',{'class':'cbi-button cbi-button-action','type':'button','click':function(){
			var duration=parseInt(pauseDuration.value,10); if(!Number.isFinite(duration)||duration<0||duration>604800){pauseMessage.textContent=_('Duration must be between 0 and 604800 seconds');return;}
			callPause(duration,pauseReason.value).then(function(r){pauseMessage.textContent=r&&r.ok?_('Monitoring paused'):r.error||_('Unable to pause monitoring');});
		}},_('Pause monitoring'));
		var resumeButton=E('button',{'class':'cbi-button cbi-button-positive','type':'button','click':function(){
			callResume('Resumed from LuCI').then(function(r){pauseMessage.textContent=r&&r.ok?_('Monitoring resumed'):r.error||_('Unable to resume monitoring');});
		}},_('Resume monitoring'));
		var pauseControls=E('div',{'class':'cbi-section'},[E('h3',{},_('Operational pause')),E('p',{},[_('Pause duration in seconds'),': ',pauseDuration,' ',_('0 means until manually resumed')]),E('p',{},[_('Reason'),': ',pauseReason]),E('p',{'class':'cbi-value-description'},_('The reason is recorded in the event history.')),pauseButton,resumeButton,' ',pauseMessage]);
		function updatePauseControls(status){pauseButton.style.display=!status||status.paused?'none':'';resumeButton.style.display=status&&status.paused?'':'none';pauseButton.disabled=!status;resumeButton.disabled=!status;pauseDuration.disabled=!status||!!status.paused;pauseReason.disabled=!status||!!status.paused;pauseMessage.textContent=status?'':_('Wanguard daemon is unavailable');}
		updatePauseControls(data[1]);
		var eventList=E('div',{}), eventMode='summary', selectedEvent=null, currentEvents=[];
		function eventSummary(ev) {
			var time=ev.time?new Date(Number(ev.time)*1000).toLocaleString():_('Unknown time');
			var detail=humanValue(ev.detail||'');
			if(detail.length>220) detail=detail.substring(0,217)+'…';
			var label=eventLabel(ev.type, ev.reason || ev.deactivation_reason || ev.activation_reason);
			return [time,label,ev.diagnosis?String(ev.diagnosis).replace(/_/g,' '):'',detail].filter(Boolean).join(' — ');
		}
		function summaryText(events) { return events.map(eventSummary).join('\n'); }
		function renderEventFields(ev) {
			var fields = [];
			[['Diagnosis',ev.diagnosis],['Details',ev.detail],['Reason',ev.reason || ev.activation_reason || ev.deactivation_reason],
			 ['Outage',ev.outage_id],['Duration',ev.duration_seconds == null ? null : durationText(ev.duration_seconds)],
			 ['Result',ev.result],['Error',ev.error]].forEach(function(pair) {
				if (pair[1] !== null && pair[1] !== undefined && pair[1] !== '')
					fields.push(E('dt',{},_(pair[0])),E('dd',{'style':'white-space:pre-wrap;overflow-wrap:anywhere'},humanValue(pair[1])));
			});
			return fields.length ? E('dl',{'class':'wanguard-event-details'},fields) : E('p',{},_('No additional human-readable details are available; the complete event remains available through Copy JSON.'));
		}
		function renderEvents(events) {
			while (eventList.firstChild) eventList.removeChild(eventList.firstChild);
			currentEvents=(events||[]).slice(-500).reverse();
			eventList.appendChild(E('div',{'class':'cbi-button-group'},[
				E('button',{'class':'cbi-button '+(eventMode==='summary'?'cbi-button-action':'cbi-button-neutral'),'type':'button','click':function(){eventMode='summary';selectedEvent=null;renderEvents(events);}},_('Summary')),
				' ',E('button',{'class':'cbi-button '+(eventMode==='details'?'cbi-button-action':'cbi-button-neutral'),'type':'button','click':function(){eventMode='details';selectedEvent=selectedEvent||currentEvents[0]||null;renderEvents(events);}},_('Details'))
			]));
			eventList.appendChild(E('p',{},[copyControl(_('Copy'),function(){return summaryText(currentEvents);}), ' ', copyControl(_('Copy JSON'),function(){return JSON.stringify(events||[],null,2);})]));
			var rows=E('div',{});
			currentEvents.forEach(function(ev) {
				rows.appendChild(E('div',{'class':'wanguard-event-row'},[E('span',{},eventSummary(ev)), ' ', E('button',{'class':'cbi-button cbi-button-link','type':'button','click':function(){eventMode='details';selectedEvent=ev;renderEvents(events);}},_('Details'))]));
			});
			eventList.appendChild(rows);
			if(eventMode==='details'&&selectedEvent)
				eventList.appendChild(E('details',{'open':true,'class':'wanguard-event-selected'},[E('summary',{},eventSummary(selectedEvent)),copyControl(_('Copy event'),function(){return eventSummary(selectedEvent)+'\n'+humanValue(selectedEvent.detail||'');}), ' ',copyControl(_('Copy JSON'),function(){return JSON.stringify(selectedEvent,null,2);}),renderEventFields(selectedEvent)]));
		}
		renderEvents(data[2].events||[]);
		var history=E('div',{'class':'cbi-section'},[E('h3',{},_('Recent events')),eventList]);
		var arpPanel=E('div',{'class':'cbi-section'});
		function renderArp(status, log, events) {
			while (arpPanel.firstChild) arpPanel.removeChild(arpPanel.firstChild);
			var a=status&&status.arp_keepalive||{};
			var logData=log&&Array.isArray(log.records)?log.records:[];
			var shown=logData.slice(-100).reverse();
			var summary=[
				_('Mode: ')+(a.configured_mode||a.mode||'disabled'),_('Runtime: ')+(a.active?_('active'):(a.state||_('inactive'))),
				_('Current reason: ')+(a.active?(a.activation_reason||_('unavailable')):(a.reason||_('none'))),
				_('Interface: ')+(a.device||'—'),_('Source / gateway: ')+(a.source_ipv4||'—')+' / '+(a.gateway_ipv4||'—'),
				_('Interval: ')+(a.interval_seconds||0)+' s; hold remaining: '+(a.automatic_remaining_seconds||0)+' s',
				_('Requests / replies / timeouts / errors: ')+[a.requests_sent||0,a.responses_received||0,a.timeouts||0,a.errors||0].join(' / '),
				_('Gateway MAC: ')+(a.gateway_mac||_('unknown')),
				_('RTT: ')+(a.rtt_sample_count?(a.minimum_rtt_ms+'–'+a.maximum_rtt_ms+' ms; median '+a.median_rtt_ms+' ms; p95 '+a.p95_rtt_ms+' ms'):_('no samples'))
			].join('\n');
			arpPanel.appendChild(E('h3',{},_('ARP keepalive')));
			arpPanel.appendChild(E('p',{},[E('strong',{},_('Mode / activity: ')),(a.configured_mode||a.mode||'disabled')+' / '+(a.active?_('Active'):(a.state||_('Inactive'))),' — ',a.active?(a.activation_reason||_('reason unavailable')):(a.reason||_('not active'))]));
			arpPanel.appendChild(E('p',{},[E('strong',{},_('Gateway: ')),(a.device||'—')+' '+(a.source_ipv4||'')+' → '+(a.gateway_ipv4||'')+' ('+(a.gateway_mac||_('MAC unknown'))+')']));
			arpPanel.appendChild(E('p',{},[E('strong',{},_('Requests / replies / timeouts / errors: ')),[a.requests_sent||0,a.responses_received||0,a.timeouts||0,a.errors||0].join(' / ')]));
			arpPanel.appendChild(E('p',{},a.rtt_sample_count?_('Recent gateway ARP RTT: minimum %s ms, average %s ms, median %s ms, p95 %s ms (%d replies).').format(a.minimum_rtt_ms,Number(a.average_rtt_ms).toFixed(2),a.median_rtt_ms,a.p95_rtt_ms,a.rtt_window_samples||0):_('No ARP response-time samples yet.')));
			if(a.last_error) arpPanel.appendChild(E('p',{'class':'alert-message'},[E('strong',{},_('Keepalive error: ')),a.last_error]));
			arpPanel.appendChild(E('p',{'class':'cbi-value-description'},_('An ARP reply confirms local gateway reachability only; it does not establish internet availability.')));
			arpPanel.appendChild(copyControl(_('Copy'),function(){return summary;})); arpPanel.appendChild(document.createTextNode(' '));
			arpPanel.appendChild(copyControl(_('Copy JSON'),function(){return JSON.stringify({status:a,records:logData},null,2);}));
			var download=E('button',{'class':'cbi-button cbi-button-neutral','type':'button','click':function(){var blob=new Blob([JSON.stringify(logData,null,2)+'\n'],{type:'application/json'});var link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='wanguard-arp-log.json';link.click();URL.revokeObjectURL(link.href);}},_('Export JSON'));
			arpPanel.appendChild(download);
			arpPanel.appendChild(E('h4',{},_('Recent ARP log (%d of %d shown)').format(shown.length,logData.length)));
			var rows=[E('tr',{},[E('th',{},_('Time')),E('th',{},_('Event')),E('th',{},_('Result / reason')),E('th',{},_('RTT'))])];
			shown.forEach(function(rec){
				var stamp=Number(rec.sent_at_ms||rec.time_ms||rec.response_at_ms||0);
				var result=rec.result||rec.reason||rec.activation_reason||rec.deactivation_reason||rec.error||'—';
			var rtt=rec.rtt_ms>=0?rttText(rec.rtt_ms):'—';
			rows.push(E('tr',{},[E('td',{},stamp?new Date(stamp).toLocaleString():_('Unknown time')),E('td',{},eventLabel(rec.event,rec.reason||rec.activation_reason||rec.deactivation_reason)),E('td',{},String(result).replace(/_/g,' ')),E('td',{},rtt)]));
			});
		arpPanel.appendChild(shown.length?E('table',{'class':'table wanguard-table'},rows):E('p',{},_('No retained ARP events for the configured log level.')));
			if(shown.length) {
				var details=E('details',{},[E('summary',{},_('Technical details for recent ARP records'))]);
				shown.forEach(function(rec){
				var pairs=[
					_('Interface: ')+(rec.device||'—'), _('Source: ')+(rec.source_ipv4||'—'), _('Gateway: ')+(rec.gateway_ipv4||'—'),
					_('Gateway MAC: ')+(rec.reply_mac||rec.gateway_mac||'—'), _('Sequence: ')+(rec.sequence==null?'—':rec.sequence),
					_('Query: ')+(rec.query_type||'—'), _('Sent: ')+(rec.sent_at_ms?new Date(Number(rec.sent_at_ms)).toLocaleString(): '—'),
					_('Reply: ')+(rec.response_at_ms?new Date(Number(rec.response_at_ms)).toLocaleString(): '—'),
					_('Result: ')+(rec.result||rec.error||rec.reason||'—'), _('Response time: ')+(rec.rtt_ms>=0?rttText(rec.rtt_ms):'—')
				];
				details.appendChild(E('details',{},[E('summary',{},(Number(rec.sent_at_ms||rec.time_ms||0)?new Date(Number(rec.sent_at_ms||rec.time_ms)).toLocaleString():_('Unknown time'))+' — '+eventLabel(rec.event,rec.reason||rec.activation_reason||rec.deactivation_reason)),E('p',{},pairs.join(' · ')),copyControl(_('Copy event'),function(){return pairs.join('\n');}), ' ',copyControl(_('Copy JSON'),function(){return JSON.stringify(rec,null,2);})]));
				});
				arpPanel.appendChild(details);
			}
		}
		renderArp(data[1],data[3],data[2].events||[]);
		var statusTab=E('div',{'data-tab':'status','data-tab-title':_('Status'),'data-tab-active':'true'},current);
		var pauseTab=E('div',{'data-tab':'pause','data-tab-title':_('Pause')},pauseControls);
		var historyTab=E('div',{'data-tab':'history','data-tab-title':_('Events')},history);
		var arpTab=E('div',{'data-tab':'arp','data-tab-title':_('ARP log')},arpPanel);
		var settingsTab=E('div',{'data-tab':'settings','data-tab-title':_('Settings')});
		refreshWanguardView = function(){return Promise.all([safeCall(callStatus,null),safeCall(callHistory,{events:[]}),safeCall(callArpLog,{records:[]})]).then(function(v){
			var scrollTop=window.scrollY, statusOpen=captureOpenDetails(statusTab.firstChild), eventOpen=captureOpenDetails(eventList), arpOpen=captureOpenDetails(arpPanel);
			var oldStatus=statusTab.firstChild, nextStatus=statusPanel(v[0],v[1].events||[]);
			statusTab.replaceChild(nextStatus,oldStatus);current=nextStatus;updatePauseControls(v[0]);renderEvents(v[1].events||[]);renderArp(v[0],v[2],v[1].events||[]);
			window.requestAnimationFrame(function(){restoreOpenDetails(nextStatus,statusOpen);restoreOpenDetails(eventList,eventOpen);restoreOpenDetails(arpPanel,arpOpen);window.scrollTo(window.scrollX,scrollTop);});
		});};
		poll.add(function(){ return refreshWanguardView(); });
		return m.render().then(function(settings){
			settingsTab.appendChild(settings);
			var tabs=E('div',{},[statusTab,pauseTab,historyTab,arpTab,settingsTab]);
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
