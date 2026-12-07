'use strict';
'require baseclass';

function availabilityTableRows(windows, durationText, translate) {
	var rows = [E('tr', {}, [E('th', {}, translate('Window')), E('th', {}, translate('Measured')),
		E('th', {}, translate('Availability')), E('th', {}, translate('Outages')),
		E('th', {}, translate('Downtime')), E('th', {}, translate('Coverage')), E('th', {}, translate('History'))])];
	['1h', '12h', '24h', '7d', 'all'].forEach(function(key) {
		var w = windows[key] || {};
		var hasMeasurements = Number(w.actual_tracking_seconds || 0) > 0;
		rows.push(E('tr', {}, [
			E('td', {}, key === 'all' ? translate('All available history') : key),
			E('td', {}, hasMeasurements ? durationText(w.actual_tracking_seconds) : translate('No measurements')),
			E('td', {}, !hasMeasurements || w.connectivity_availability_percent == null ? translate('Unknown') : Number(w.connectivity_availability_percent).toFixed(2) + '%'),
			E('td', {}, !hasMeasurements || w.confirmed_outages == null ? translate('Unknown') : String(w.confirmed_outages)),
			E('td', {}, !hasMeasurements || w.confirmed_downtime_seconds == null ? translate('Unknown') : durationText(w.confirmed_downtime_seconds)),
			E('td', {}, !hasMeasurements || w.measurement_coverage_percent == null ? translate('Unknown') : Number(w.measurement_coverage_percent).toFixed(1) + '%'),
			E('td', {}, w.history_truncated ? translate('Older history trimmed') : w.window_fully_available === false ? translate('Partial period') : translate('Available'))
		]));
	});
	return E('table', { 'class': 'table' }, rows);
}

return baseclass.extend({
	availabilityTableRows: availabilityTableRows
});
