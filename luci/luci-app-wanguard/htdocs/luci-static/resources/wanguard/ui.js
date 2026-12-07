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

return baseclass.extend({
	availabilityTableRows: availabilityTableRows
});
