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
		if (record.event !== 'arp_query' || record.cycle_id == null) {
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
		var observed = Object.keys(cycle.indexes || {}).length;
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
	groupArpCycles: groupArpCycles
});
