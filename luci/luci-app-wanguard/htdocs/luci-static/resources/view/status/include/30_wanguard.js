'use strict';
'require baseclass';
'require rpc';

var callWanguardStatus = rpc.declare({
	object: 'wanguard',
	method: 'status',
	expect: {}
});

var callWanguardHistory = rpc.declare({
	object: 'wanguard',
	method: 'history',
	expect: {}
});

function formatTime(timestamp) {
	return timestamp ? new Date(Number(timestamp) * 1000).toLocaleString() : null;
}

function formatDuration(seconds) {
	seconds = Math.max(0, Math.floor(Number(seconds) || 0));
	var hours = Math.floor(seconds / 3600);
	var minutes = Math.floor((seconds % 3600) / 60);
	var remainder = seconds % 60;
	var parts = [];
	if (hours)
		parts.push(_('%d h').format(hours));
	if (minutes)
		parts.push(_('%d min').format(minutes));
	if (remainder || !parts.length)
		parts.push(_('%d s').format(remainder));
	return parts.join(' ');
}

function latestEvent(events, types) {
	for (var i = events.length - 1; i >= 0; i--) {
		if (types.indexOf(events[i].type) !== -1)
			return events[i];
	}

	return null;
}

function safeCall(call, fallback) {
	return Promise.resolve().then(call).catch(function() {
		return fallback;
	});
}

return baseclass.extend({
	title: _('Wanguard'),

	load: function() {
		return Promise.all([
			safeCall(callWanguardStatus, null),
			safeCall(callWanguardHistory, { events: [] })
		]);
	},

	render: function(data) {
		var status = data[0];
		var events = data[1] && Array.isArray(data[1].events) ? data[1].events : [];
		var table = E('table', { 'class': 'table' });

		function row(label, value) {
			if (value == null || value === '')
				value = _('Unknown');

			table.appendChild(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'width': '33%' }, label),
				E('td', { 'class': 'td left' }, String(value))
			]));
		}

		if (!status) {
			row(_('Monitor'), _('Daemon unavailable'));
			return table;
		}

		var connectivity = status.connectivity_state || _('Unknown');
		var latestConnected = latestEvent(events, [ 'connectivity_established', 'connectivity_restored' ]);
		var latestLost = latestEvent(events, [ 'connectivity_lost', 'initial_connectivity_failure' ]);
		var online = connectivity === 'online';

		if (status.paused)
			row(_('Monitor'), _('Paused'));
		else if (!status.monitor_enabled)
			row(_('Monitor'), _('Disabled'));
		else
			row(_('Monitor'), _('Active'));

		row(_('Current diagnosis'), (status.state || _('Unknown')) + (status.confidence ? ' (' + status.confidence + ')' : ''));
		row(_('Connectivity'), status.connectivity_state_stale ? connectivity + ' (' + _('last known') + ')' : connectivity);
		var outages = status.diagnostic_outages || {};
		var coverage = status.coverage || {};
		row(_('Confirmed diagnostic outages'), outages.confirmed_outages || 0);
		row(_('Recovered diagnostic outages'), outages.recovered_outages || 0);
		row(_('Active diagnostic outage'), outages.active_outage ? _('Yes — %s').format(formatDuration(outages.active_duration_seconds)) : _('No'));
		row(_('Observed downtime'), formatDuration(outages.total_observed_downtime_seconds));
		if (coverage.connectivity_availability_percent != null)
			row(_('Measured availability'), Number(coverage.connectivity_availability_percent).toFixed(3) + '%');
		row(_('Lifecycle loss transitions (thresholded)'), status.connectivity_losses || 0);

		var arp = status.arp_keepalive || null;
		if (arp)
			row(_('ARP keepalive'), (arp.mode || _('Unknown')) + ': ' + (arp.state || _('Unknown')));
		else
			row(_('ARP keepalive'), _('Not reported'));

		if (online) {
			if (latestConnected)
				row(_('Online since'), formatTime(latestConnected.time));
			else if (status.ever_connected)
				row(_('Online since'), _('Before retained event history'));
			else
				row(_('Online since'), _('Awaiting confirmed connection'));
		}
		else if (latestConnected && latestLost && Number(latestLost.time) >= Number(latestConnected.time)) {
			row(_('Last online period'), formatTime(latestConnected.time) + ' – ' + formatTime(latestLost.time));
		}
		else if (latestConnected) {
			row(_('Last confirmed online'), formatTime(latestConnected.time));
		}
		else if (status.ever_connected) {
			row(_('Last confirmed online'), _('Before retained event history'));
		}
		else {
			row(_('Last confirmed online'), _('No confirmed connection this session'));
		}

		if (status.outage)
			row(_('Current outage duration'), '%t'.format(status.outage_seconds || 0));

		return table;
	}
});
