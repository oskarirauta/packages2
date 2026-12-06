"use strict";
"require view";
"require rpc";
"require form";
"require ui";
"require uci";
"require poll";

var callStatus = rpc.declare({ object: 'wanguard', method: 'status', expect: {} });
var callHistory = rpc.declare({ object: 'wanguard', method: 'history', expect: {} });
var callArpLog = rpc.declare({ object: 'wanguard', method: 'arp_log', expect: {} });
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

function statusPanel(status) {
	if (!status)
		return E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('Current diagnosis')),
			E('p', {}, _('Wanguard daemon is unavailable. Start the service to view live status.'))
		]);

	var confidence = status.confidence || 'inconclusive';
	var confidenceText = confidence === 'confirmed' ? _('Confirmed by available evidence') :
		confidence === 'partial' ? _('Partial: some checks were unavailable') : _('Inconclusive: available checks cannot establish WAN state');
	var state = status.state || 'starting';
	var lifecycleState = status.connectivity_state || 'acquiring';
	if (status.connectivity_state_stale)
		lifecycleState += ' (' + _('last known') + ')';
	var startedAt = status.started_at ? new Date(status.started_at * 1000).toLocaleString() : _('Unknown');
	var lastCheckAt = status.last_check_available ? new Date(status.last_check_at * 1000).toLocaleString() : _('No completed check');
	var lastCheckAge = status.last_check_available ? _(' (%d seconds ago)').format(status.last_check_age_seconds) : '';
	var facts = status.checks || {};
	var periodicity = status.periodicity || {};
	var coverage = status.coverage || {};
	var periodicityText = periodicity.outlier_count > 0 ? _('Spacing analysis found %d anomalous interval(s); temporal pattern alone does not establish a cause').format(periodicity.outlier_count) :
		periodicity.status === 'regular_spacing_observed' ? _('Regular outage spacing observed; this does not identify a cause') :
		periodicity.status === 'no_regular_spacing_observed' ? _('No regular outage spacing detected') : _('Not enough confirmed connectivity losses to assess spacing');
	var evidenceText = JSON.stringify(facts, null, 2);
	var evidence = E('pre', { 'style': 'white-space:pre-wrap;overflow-wrap:anywhere' }, evidenceText);
	var periodicityJson = JSON.stringify(periodicity, null, 2);
	var coverageJson = JSON.stringify(coverage, null, 2);
	var children = [
		E('h3', {}, _('Current diagnosis')),
		copyControl(_('Copy current diagnosis'), function() { return JSON.stringify({ state: state, reason: status.reason || '', confidence: confidence, last_check_at: status.last_check_at || null, checks: facts }, null, 2); }),
		E('p', {}, [E('strong', {}, _('Daemon started: ')), startedAt]),
		E('p', {}, [E('strong', {}, _('Soft start: ')), status.startup_grace_active ? _('Active, %d seconds remaining').format(status.startup_grace_remaining_seconds) : _('Complete')]),
		E('p', {}, [E('strong', {}, _('State: ')), state]),
		E('p', {}, [E('strong', {}, _('Confidence: ')), confidenceText]),
		E('p', {}, status.reason || _('Waiting for the first check')),
		E('p', {}, [E('strong', {}, _('Confirmed outage: ')), status.outage ? _('Yes') : _('No')]),
		E('p', {}, [E('strong', {}, _('Monitoring: ')), status.paused ? _('Paused') : status.monitor_enabled ? _('Enabled') : _('Disabled in configuration')]),
		E('p', {}, [E('strong', {}, _('Connectivity lifecycle: ')), lifecycleState]),
		E('p', {}, [E('strong', {}, _('Session transitions: ')), _('Initial failures'), ': ' + (status.initial_connectivity_failures || 0) + ', ', _('Established'), ': ' + (status.connectivity_establishments || 0) + ', ', _('Later losses'), ': ' + (status.connectivity_losses || 0) + ', ', _('Restorations'), ': ' + (status.connectivity_restorations || 0)]),
		E('h4', {}, _('Observed evidence')),
		copyControl(_('Copy evidence'), function() { return evidenceText; }),
		evidence,
		E('h4', {}, _('Outage timing pattern')),
		E('p', {}, periodicityText),
		copyControl(_('Copy periodicity'), function() { return periodicityJson; }),
		E('pre', { 'style': 'white-space:pre-wrap;overflow-wrap:anywhere' }, periodicityJson),
		E('h4', {}, _('Session coverage')),
		copyControl(_('Copy coverage'), function() { return coverageJson; }),
		E('pre', { 'style': 'white-space:pre-wrap;overflow-wrap:anywhere' }, coverageJson),
		E('p', {}, [E('strong', {}, _('Recovery phase: ')), status.recovery_phase || 'idle'])
	];
	if (status.paused)
		children.splice(7, 0, E('p', {}, [E('strong', {}, _('Pause: ')), status.pause_reason || _('No reason supplied'), ' — ', status.pause_duration_seconds ? _('automatic resume in %d seconds').format(status.pause_remaining_seconds || 0) : _('until manually resumed')]));
	children.splice(4, 0, E('p', {}, [E('strong', {}, _('Last completed check: ')), lastCheckAt, lastCheckAge, status.last_check_available ? ' — ' + status.last_check_diagnosis + ' (' + status.last_check_confidence + ')' : '']));
	if (status.checks_stale && status.last_check_available)
		children.splice(5, 0, E('p', {}, _('Evidence and traffic rates are from the last check and are stale.')));
	else if (!status.last_check_available)
		children.splice(5, 0, E('p', {}, _('No completed measurement is available yet.')));
	return E('div', { 'class': 'cbi-section' }, children);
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
		var mode=ak.option(form.ListValue,'mode',_('Mode'));
		mode.value('disabled',_('Disabled')); mode.value('automatic',_('Automatic')); mode.value('always',_('Always'));
		mode.description=_('ARP confirms local gateway reachability only; it does not establish internet availability.');
		var ai=ak.option(form.Value,'interval',_('Request interval (seconds)')); ai.datatype='range(1,3600)';
		var ah=ak.option(form.Value,'automatic_hold',_('Automatic maintenance after outage (seconds)')); ah.datatype='range(60,86400)';
		var alog=ak.option(form.ListValue,'log_level',_('ARP diagnostic log level'));
		alog.value('off',_('Off (summary only)')); alog.value('anomalies',_('Anomalies (default)')); alog.value('full',_('Full (every request)'));
		var ap=ak.option(form.Value,'log_path',_('ARP log path'));
		ap.description=_('The backend only accepts paths under /tmp or /var/log. The default uses RAM-backed /tmp.');
		var ab=ak.option(form.Value,'log_max_bytes',_('ARP log size limit (bytes)')); ab.datatype='range(8192,1048576)';
		var ast=ak.option(form.Value,'slow_threshold_ms',_('Slow ARP response threshold (ms)')); ast.datatype='range(10,10000)';
		var current=statusPanel(data[1]);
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
		var eventList=E('div',{});
		function renderEvents(events) {
				while (eventList.firstChild) eventList.removeChild(eventList.firstChild);
			var serialized=JSON.stringify(events,null,2);
			eventList.appendChild(copyControl(_('Copy recent events'),function(){return serialized;}));
			(events||[]).slice(-100).reverse().forEach(function(ev){
				var time=ev.time?new Date(Number(ev.time)*1000).toLocaleString():_('Unknown time');
				var detail=ev.detail||'';
				if (detail.length > 180) detail=detail.substring(0,177)+'…';
				var summary=[time,ev.type||_('event'),ev.diagnosis||'',detail].filter(Boolean).join(' — ');
				var pre=E('pre',{'style':'white-space:pre-wrap;overflow-wrap:anywhere'},JSON.stringify(ev,null,2));
				var details=E('details',{},[E('summary',{},summary),copyControl(_('Copy full event'),function(){return JSON.stringify(ev,null,2);}),pre]);
				eventList.appendChild(details);
			});
		}
		renderEvents(data[2].events||[]);
		var history=E('div',{'class':'cbi-section'},[E('h3',{},_('Recent events (summary; expand for full evidence)')),eventList]);
		var arpPanel=E('div',{'class':'cbi-section'});
		function renderArp(status, log, events) {
			while (arpPanel.firstChild) arpPanel.removeChild(arpPanel.firstChild);
			var a=status&&status.arp_keepalive||{};
			var logData=log&&Array.isArray(log.records)?log.records:[];
			var text=JSON.stringify(a,null,2), all=JSON.stringify(logData,null,2);
			arpPanel.appendChild(E('h3',{},_('ARP keepalive')));
			arpPanel.appendChild(E('p',{},[E('strong',{},_('Mode/state: ')),(a.mode||'disabled')+' / '+(a.state||'unknown'),a.active?' — '+_('actively sending requests'):'']));
			arpPanel.appendChild(E('p',{},[E('strong',{},_('Gateway: ')),(a.device||'—')+' '+(a.source_ipv4||'')+' → '+(a.gateway_ipv4||'')+' ('+(a.gateway_mac||'MAC unknown')+')']));
			arpPanel.appendChild(E('p',{},[E('strong',{},_('Requests / replies / timeouts: ')),(a.requests_sent||0)+' / '+(a.responses_received||0)+' / '+(a.timeouts||0)]));
			arpPanel.appendChild(E('p',{},_('An ARP reply proves local layer-2 gateway reachability, not internet connectivity.')));
			arpPanel.appendChild(copyControl(_('Copy ARP summary'),function(){return text;}));
			arpPanel.appendChild(E('pre',{'style':'white-space:pre-wrap;overflow-wrap:anywhere'},text));
			arpPanel.appendChild(E('h4',{},_('ARP keepalive log')));
			arpPanel.appendChild(copyControl(_('Copy retained log'),function(){return all;}));
			var download=E('button',{'class':'cbi-button cbi-button-neutral','type':'button','click':function(){var blob=new Blob([all+'\n'],{type:'application/json'});var link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='wanguard-arp-log.json';link.click();URL.revokeObjectURL(link.href);}},_('Export retained log'));
			arpPanel.appendChild(download);
			var records=E('div',{}); logData.forEach(function(rec){
				var stamp=Number(rec.sent_at_ms||rec.time_ms||0), nearest=null, delta=300001;
				(events||[]).forEach(function(ev){var eventStamp=Number(ev.time||0)*1000;var distance=Math.abs(eventStamp-stamp);if(stamp&&eventStamp&&distance<delta){nearest=ev;delta=distance;}});
				var relation=nearest&&delta<=300000?_('Nearby Wanguard event: %s (%s seconds); timing correlation only, not proof of cause.').format(nearest.type||_('event'),Math.round(delta/1000)):_('No Wanguard event within five minutes.');
				var recordDetails=E('details',{},[E('summary',{},(stamp?new Date(stamp).toLocaleString():'')+' — '+(rec.event||rec.result||'record')+' — '+(rec.device||'')+' '+(rec.gateway_ipv4||'')),E('p',{},relation),copyControl(_('Copy full ARP record'),function(){return JSON.stringify(rec,null,2);}),E('pre',{'style':'white-space:pre-wrap;overflow-wrap:anywhere'},JSON.stringify(rec,null,2))]);
				records.appendChild(recordDetails);
			});
			arpPanel.appendChild(records);
		}
		renderArp(data[1],data[3],data[2].events||[]);
		var statusTab=E('div',{'data-tab':'status','data-tab-title':_('Status'),'data-tab-active':'true'},current);
		var pauseTab=E('div',{'data-tab':'pause','data-tab-title':_('Pause')},pauseControls);
		var historyTab=E('div',{'data-tab':'history','data-tab-title':_('Events')},history);
		var arpTab=E('div',{'data-tab':'arp','data-tab-title':_('ARP log')},arpPanel);
		var settingsTab=E('div',{'data-tab':'settings','data-tab-title':_('Settings')});
		poll.add(function(){return Promise.all([safeCall(callStatus,null),safeCall(callHistory,{events:[]}),safeCall(callArpLog,{records:[]})]).then(function(v){statusTab.replaceChild(statusPanel(v[0]),current);current=statusTab.firstChild;updatePauseControls(v[0]);renderEvents(v[1].events||[]);renderArp(v[0],v[2],v[1].events||[]);});});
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
