'use strict';
'require baseclass';

function availabilityTableRows(windows, durationText, translate) {
	function percent(value) {
		var n = Number(value);
		if (!Number.isFinite(n)) return translate('Unknown');
		if (n < 100 && n >= 99.95) return '>99.9%';
		if (n > 0 && n < 0.05) return '<0.1%';
		return n.toFixed(1) + '%';
	}
	var rows = [E('tr', {}, [E('th', {}, translate('Window')), E('th', {}, translate('Measured')),
		E('th', {}, translate('Availability')), E('th', {}, translate('Outages')),
		E('th', {}, translate('Downtime')), E('th', {}, translate('Coverage')), E('th', {}, translate('History'))])];
	['1h', '12h', '24h', '7d', 'session', 'all'].forEach(function(key) {
		var w = windows[key] || {};
		var hasMeasurements = Number(w.actual_tracking_seconds || 0) > 0;
		rows.push(E('tr', {}, [
			E('td', {}, key === 'all' ? translate('All available history') : key === 'session' ? translate('Current session') : key),
			E('td', {}, hasMeasurements ? durationText(w.actual_tracking_seconds) : translate('No measurements')),
			E('td', {}, !hasMeasurements || w.connectivity_availability_percent == null ? translate('Unknown') : percent(w.connectivity_availability_percent)),
			E('td', {}, !hasMeasurements || w.confirmed_outages == null ? translate('Unknown') : String(w.confirmed_outages)),
			E('td', {}, !hasMeasurements || w.confirmed_downtime_seconds == null ? translate('Unknown') : durationText(w.confirmed_downtime_seconds)),
			E('td', {}, !hasMeasurements || w.measurement_coverage_percent == null ? translate('Unknown') : percent(w.measurement_coverage_percent)),
			E('td', {}, w.history_truncated ? translate('Older history trimmed') : w.window_fully_available === false ? translate('Partial period') : translate('Available'))
		]));
	});
	return E('table', { 'class': 'table wanguard-table' }, rows);
}

function diagnosticGroups(elements) {
	// Pass DOM nodes as the child list itself. Passing the array as one child
	// makes LuCI stringify every element as [object HTML…Element].
	return E('div', { 'class': 'wanguard-diagnostic-groups' }, elements);
}

function kpi(title, value, note) {
	return E('div', { 'class': 'wanguard-kpi' }, [
		E('div', { 'class': 'wanguard-kpi-title' }, title),
		E('div', { 'class': 'wanguard-kpi-value' }, value),
		note ? E('div', { 'class': 'wanguard-kpi-note' }, note) : null
	]);
}

function stateBadge(label, state) {
	var normalized = String(state || 'unknown').toLowerCase();
	var tone = ['healthy', 'success', 'running', 'online'].includes(normalized) ? 'good' :
		['active'].includes(normalized) ? 'active' :
		['offline', 'error', 'failed', 'timeout'].includes(normalized) ? 'bad' :
		['paused', 'degraded', 'partial', 'warning'].includes(normalized) ? 'warning' : 'unknown';
	return E('span', { 'class': 'wanguard-state-badge wanguard-state-' + tone, 'role': 'status' }, label);
}

function monitorCapsule(label, state) {
	var normalized = String(state || 'unknown').toLowerCase();
	var tone = ['running', 'enabled'].includes(normalized) ? 'good' :
		['paused'].includes(normalized) ? 'warning' : 'neutral';
	return E('span', { 'class': 'wanguard-monitor-capsule wanguard-monitor-' + tone, 'role': 'status' }, label);
}

function requestCount(value) {
	var n = Number(value);
	if (!Number.isFinite(n)) return _('Unknown');
	return n === 1 ? _('1 request') : _('%d requests').format(n);
}

function styles() {
	return '.wanguard-ui .wanguard-table th,.wanguard-ui .wanguard-table td{text-align:left}.wanguard-ui .wanguard-table th{white-space:nowrap}.wanguard-ui .wanguard-kpi-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem;max-width:760px;margin:.8rem 0}.wanguard-ui .wanguard-kpi{padding:.35rem .55rem;border-left:2px solid var(--border-color,#bbb);background:var(--background-color-body,transparent)}.wanguard-ui .wanguard-kpi-title,.wanguard-ui .wanguard-meta-label{display:block;font-size:.86em;opacity:.78}.wanguard-ui .wanguard-kpi-value{font-size:1.5em;font-weight:600;line-height:1.3}.wanguard-ui .wanguard-kpi-note{font-size:.82em;opacity:.8}.wanguard-ui .wanguard-section-heading{display:flex;align-items:baseline;justify-content:space-between;gap:1rem}.wanguard-ui .wanguard-section-heading h3,.wanguard-ui .wanguard-section-heading h4{margin:.2em 0}.wanguard-ui .wanguard-status-overview{max-width:760px}.wanguard-ui .wanguard-arp-analysis-heading{max-width:760px}.wanguard-ui .wanguard-status-meta{display:grid;grid-template-columns:repeat(3,minmax(9rem,1fr));gap:1rem;max-width:760px;margin:.6rem 0}.wanguard-ui .wanguard-status-meta>div{display:flex;flex-direction:column;gap:.15rem}.wanguard-ui .wanguard-period-context{display:flex;flex-wrap:wrap;align-items:baseline;gap:.5rem 1.2rem;margin:.5rem 0}.wanguard-ui .wanguard-period-context>div{min-width:0}.wanguard-ui .wanguard-period-note{margin-top:.25rem;margin-bottom:.25rem;color:var(--text-color,inherit);opacity:.85}.wanguard-ui .wanguard-period-note-line{display:block}.wanguard-ui .wanguard-period-note-line+.wanguard-period-note-line{margin-top:.15rem}.wanguard-ui .cbi-value-description:not(:empty)::before{top:.12em}.wanguard-ui .wanguard-connection-state{margin:0}.wanguard-ui .wanguard-arp-overview{max-width:760px;border-top:1px solid var(--border-color,#ccc);padding:.7em 0;margin-top:.7em}.wanguard-ui .wanguard-history-controls,.wanguard-ui .wanguard-monitor-controls{max-width:760px;margin-top:1rem;padding:.7rem 0;border-top:1px solid var(--border-color,#ccc)}.wanguard-ui .wanguard-history-controls>div,.wanguard-ui .wanguard-monitor-controls>div{padding:.5rem 0}.wanguard-ui .wanguard-history-controls-paused{border-top:0;padding-top:0}.wanguard-ui .wanguard-monitor-capsule{display:inline-block;align-self:flex-start;padding:.12em .55em;border:1px solid var(--border-color,#bbb);border-radius:1em;font-size:.88em;font-weight:600;line-height:1.35}.wanguard-ui .wanguard-monitor-good{color:var(--success-color-high,#218838);background:rgba(var(--success-color-high-rgb,33,136,56),.14);border-color:var(--success-color-high,#218838)}.wanguard-ui .wanguard-monitor-warning{color:var(--warn-color-high,var(--warning-color,#9a6700));background:rgba(239,189,11,.16);border-color:var(--warn-color-high,var(--warning-color,#9a6700))}.wanguard-ui .wanguard-monitor-neutral{color:var(--text-color,inherit);background:var(--background-color-low,rgba(127,127,127,.1))}.wanguard-ui .wanguard-state-badge{display:inline-block;padding:0;border:0;border-radius:0;font-size:1em;font-weight:600}.wanguard-ui .wanguard-state-good{color:var(--success-color,#218838)}.wanguard-ui .wanguard-state-active{color:var(--primary-color,#0055aa)}:root[data-darkmode="true"] .wanguard-ui .wanguard-state-active{color:#64b5f6}.wanguard-ui .wanguard-state-warning{color:var(--warning-color,#9a6700)}.wanguard-ui .wanguard-state-bad{color:var(--error-color,#c00)}.wanguard-ui .wanguard-state-unknown{color:var(--text-color,inherit);opacity:.8}.wanguard-ui .wanguard-resume-now{padding:.65rem;margin:.5rem 0;border-left:3px solid var(--warning-color,#c69500)}.wanguard-ui .wanguard-event-row{display:block;border-bottom:1px solid var(--border-color,#ddd);padding:.45rem 0}.wanguard-ui .wanguard-event-row summary{cursor:pointer}.wanguard-ui .wanguard-event-disclosure{list-style:none}.wanguard-ui .wanguard-event-disclosure::-webkit-details-marker{display:none}.wanguard-ui .wanguard-event-disclosure-icon{display:inline-block;grid-column:3;grid-row:1;justify-self:end;align-self:start;font-size:1.1em;font-weight:600;line-height:1;transition:transform .12s ease}.wanguard-ui .wanguard-event-row[open] .wanguard-event-disclosure-icon{transform:rotate(90deg)}.wanguard-ui .wanguard-event-line{display:grid;grid-template-columns:minmax(5.5rem,auto) minmax(0,1fr) auto;align-items:baseline;gap:.4rem .8rem}.wanguard-ui .wanguard-event-time{white-space:nowrap;font-variant-numeric:tabular-nums;opacity:.8}.wanguard-ui .wanguard-event-title{font-weight:600}.wanguard-ui .wanguard-event-summary{display:block;margin:.12rem 0 0;opacity:.82}.wanguard-ui .wanguard-event-date{margin:.8rem 0 .25rem;font-size:1em}.wanguard-ui .wanguard-event-details{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.2em .8em;margin:.55rem 0}.wanguard-ui .wanguard-event-details dt{font-weight:600}.wanguard-ui .wanguard-event-details dd{margin:0;overflow-wrap:anywhere}.wanguard-ui .wanguard-arp-event-details{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.2em .8em}.wanguard-ui .wanguard-arp-event-details dt{font-weight:600}.wanguard-ui .wanguard-arp-event-details dd{margin:0;overflow-wrap:anywhere}.wanguard-ui .wanguard-expanded-row>td{padding:0 .6rem .8rem 1.4rem;background:var(--background-color-low,#f6f6f6)}.wanguard-ui .wanguard-expanded-content{padding:.7rem;border-left:2px solid var(--border-color,#bbb)}.wanguard-ui .wanguard-arp-heading{display:flex;flex-wrap:wrap;gap:1rem 2rem;align-items:center;margin:.5rem 0}.wanguard-ui .wanguard-arp-heading>div{min-width:9rem}.wanguard-ui .wanguard-arp-context{display:flex;flex-wrap:wrap;gap:.45rem 1.2rem;max-width:760px;margin:.7rem 0}.wanguard-ui .wanguard-row-toggle{padding:0;border:0;background:none;color:inherit;text-align:left;font-weight:600;cursor:pointer}.wanguard-ui .wanguard-settings-hint{display:block;margin-top:.3rem;opacity:.8}.wanguard-ui .wanguard-local-alert-heading{display:block;width:100%;min-width:100%;box-sizing:border-box}.wanguard-ui .wanguard-local-alert-heading hr{display:block;width:100%;min-width:100%;box-sizing:border-box;margin:.35rem 0;border:0;border-top:1px solid var(--border-color,#ccc)}.wanguard-ui .wanguard-local-alert-heading h4{margin:.35rem 0}@media(max-width:760px){.wanguard-ui .wanguard-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wanguard-ui .wanguard-status-meta{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:440px){.wanguard-ui .wanguard-kpi-grid{grid-template-columns:minmax(0,1fr)}.wanguard-ui .wanguard-status-meta{grid-template-columns:minmax(0,1fr)}.wanguard-ui .wanguard-table{display:block;overflow-x:auto}.wanguard-ui .wanguard-table th{white-space:normal}.wanguard-ui .wanguard-event-line{grid-template-columns:minmax(4.5rem,auto) minmax(0,1fr) auto;gap:.15rem .5rem}.wanguard-ui .wanguard-event-time{grid-column:1}.wanguard-ui .wanguard-event-line>div{grid-column:2}.wanguard-ui .wanguard-event-disclosure-icon{grid-column:3;grid-row:1}}';
}

function groupArpCycles(records, configuredRequests) {
	var cycles = {}, explicit = {}, grouped = [];
	(records || []).forEach(function(record) {
		if (record.event === 'arp_cycle' && record.cycle_id != null) {
			var id = String(record.cycle_id);
			var cycle = Object.assign({}, record, { raw_records: [record] });
			explicit[id] = cycles[id] = cycle;
			grouped.push(cycle);
		}
	});
	(records || []).forEach(function(record) {
		if (!['arp_query', 'send_error'].includes(record.event) || record.cycle_id == null) {
			if (record.event !== 'arp_cycle') grouped.push(record);
			return;
		}
		var id = String(record.cycle_id), cycle = cycles[id];
		if (!cycle) {
			cycle = cycles[id] = {
				event: 'arp_cycle', cycle_id: record.cycle_id,
				device: record.device, source_ipv4: record.source_ipv4,
				gateway_ipv4: record.gateway_ipv4, mode: record.mode,
				requests_expected: Number(record.requests_expected || configuredRequests || 1),
				requests_sent: 0, requests_attempted: 0,
				replies: 0, timeouts: 0, errors: 0, rtts: [], children: [], indexes: {},
				sent_at_ms: record.sent_at_ms, result: 'unknown'
			};
			grouped.push(cycle);
		}
		cycle.children = cycle.children || [];
		var index = String(record.cycle_index == null ? record.sequence : record.cycle_index);
		if (cycle.indexes && cycle.indexes[index]) return;
		if (!cycle.indexes) cycle.indexes = {};
		cycle.indexes[index] = true;
		cycle.children.push(record);
		cycle.raw_records = cycle.raw_records || [];
		cycle.raw_records.push(record);
		cycle.sent_at_ms = Math.max(Number(cycle.sent_at_ms || 0), Number(record.sent_at_ms || 0));
		if (!explicit[id]) {
			cycle.requests_attempted++;
			if (record.event === 'arp_query')
				cycle.requests_sent++;
			if (record.result === 'reply') {
				cycle.replies++;
				if (Number(record.rtt_ms) >= 0) cycle.rtts.push(Number(record.rtt_ms));
			} else if (record.result === 'timeout') cycle.timeouts++;
			else cycle.errors++;
		}
	});
	Object.keys(cycles).forEach(function(id) {
		var cycle = cycles[id];
		cycle.children = (cycle.children || []).sort(function(a, b) {
			return Number(a.cycle_index || a.sequence || 0) - Number(b.cycle_index || b.sequence || 0);
		});
		if (explicit[id]) {
			cycle.sent_at_ms = Number(cycle.ended_at_ms || cycle.started_at_ms || cycle.sent_at_ms || 0);
			return;
		}
		var expected = Number(cycle.requests_expected || 1);
		var observed = cycle.requests_attempted;
		cycle.retained_records = observed;
		cycle.result = observed < expected ? 'retained sample incomplete' :
			cycle.replies === expected ? 'success' : cycle.replies ? 'partial' : 'failed';
		cycle.rtt_ms = cycle.rtts.length ? cycle.rtts.reduce(function(a, b) { return a + b; }, 0) / cycle.rtts.length : -1;
	});
	return grouped.sort(function(a, b) {
		return Number(b.ended_at_ms || b.sent_at_ms || b.time_ms || 0) - Number(a.ended_at_ms || a.sent_at_ms || a.time_ms || 0);
	});
}

return baseclass.extend({
	availabilityTableRows: availabilityTableRows,
	diagnosticGroups: diagnosticGroups,
	groupArpCycles: groupArpCycles,
	kpi: kpi,
	stateBadge: stateBadge,
	monitorCapsule: monitorCapsule,
	requestCount: requestCount
	, styles: styles
});
