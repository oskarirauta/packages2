'use strict';
'require view';
'require rpc';

function declare(method, params) {
    return rpc.declare({
        object: 'parental',
        method: method,
        params: params,
        reject: true
    });
}

const calls = {
    status: declare('status'),
    enable: declare('enable'),
    disable: declare('disable'),
    block: declare('block', ['service']),
    unblock: declare('unblock', ['service']),
    block_all: declare('block_all'),
    allow_all: declare('allow_all'),
    restricted: declare('restricted', ['mode']),
    reload: declare('reload')
};

const access = rpc.declare({
    object: 'session',
    method: 'access',
    params: ['scope', 'object', 'function'],
    expect: { access: false }
});

function requireSuccess(result) {
    if (!result || result.success !== true)
        throw new Error(result?.error || _('Parental controls did not return a valid response.'));

    return result;
}

function modeLabel(mode) {
    switch (mode) {
    case 'off': return _('Off');
    case 'moderate': return _('Moderate');
    case 'strict': return _('Strict');
    case 'blocked': return _('YouTube blocked');
    default: return _('Unknown');
    }
}

function button(label, onclick, tone) {
    return E('button', {
        type: 'button',
        class: tone ? 'btn cbi-button cbi-button-' + tone : 'btn cbi-button',
        click: onclick
    }, label);
}

function actions(alignment, children, className) {
    return E('div', {
        class: className || '',
        style: 'display:flex;justify-content:' + alignment +
            ';align-items:center;flex-wrap:wrap;gap:.5rem'
    }, children.filter(Boolean));
}

function row(label, value) {
    return E('tr', { class: 'tr' }, [
        E('th', { class: 'td', scope: 'row', style: 'width:36%' }, [label]),
        E('td', { class: 'td', style: 'text-align:right' },
            Array.isArray(value) ? value : [value])
    ]);
}

return view.extend({
    handleSave: null,
    handleSaveApply: null,
    handleReset: null,

    render: function() {
        this.feedback = E('p', { role: 'status', 'aria-live': 'polite' });
        this.content = E('div');
        const page = E('div', {}, [
            E('h2', {}, _('Parental Controls')),
            this.feedback,
            this.content
        ]);

        return this.refresh().then(() => page);
    },

    refresh: async function() {
        try {
            const state = requireSuccess(await calls.status());
            const permissions = await Promise.all(
                Object.keys(calls).map(async method => [
                    method, await access('ubus', 'parental', method)
                ])
            );

            this.permissions = Object.fromEntries(permissions);
            this.content.replaceChildren(this.controls(state));
        }
        catch (error) {
            this.feedback.textContent = error.message;
            this.content.replaceChildren(button(_('Refresh status'), () => this.refresh()));
        }
    },

    run: async function(method, argument) {
        if (this.busy)
            return;

        this.busy = true;
        for (const control of this.content.querySelectorAll('button, select'))
            control.disabled = true;

        this.feedback.textContent = _('Applying changes…');

        try {
            requireSuccess(await calls[method](...(argument == null ? [] : [argument])));
            this.feedback.textContent = _('Changes applied.');
        }
        catch (error) {
            this.feedback.textContent = error.message;
        }

        try {
            await this.refresh();
        }
        finally {
            this.busy = false;
        }
    },

    controls: function(state) {
        const config = state.config;
        const integration = state.integration;
        const runtime = integration.runtime;
        const action = (method, label, arg, tone) =>
            this.permissions[method] ? button(label, () => this.run(method, arg), tone) : null;

        const mode = E('select', {
            class: 'cbi-input-select',
            style: 'width:auto;max-width:100%',
            'aria-label': _('YouTube Restricted Mode')
        },
            ['off', 'moderate', 'strict'].map(value =>
                E('option', { value: value }, modeLabel(value))));
        mode.value = config.restricted.configured;

        const master = config.enabled ? 'disable' : 'enable';
        const settings = [
            row(_('Parental controls'), actions('flex-end', [
                action(master, config.enabled ? _('Disable') : _('Enable'))
            ])),
            row(_('YouTube Restricted Mode'), this.permissions.restricted ? actions('flex-end', [
                mode,
                button(_('Apply'), () => this.run('restricted', mode.value), 'positive')
            ]) : modeLabel(config.restricted.configured))
        ];

        if (config.restricted.effective !== config.restricted.configured)
            settings.push(row(_('YouTube policy from settings'),
                modeLabel(config.restricted.effective)));

        const services = config.services.map(service => {
            const method = service.enabled ? 'unblock' : 'block';

            return row(service.name, actions('flex-end', [
                action(method, service.enabled ? _('Allow') : _('Block'), service.id,
                    service.enabled ? 'positive' : 'negative')
            ]));
        });

        const observed = runtime.dnsmasq_running == null ? _('Unknown') :
            runtime.dnsmasq_running ? _('Running') : _('Stopped');

        return E('div', {}, [
            integration.pending ? E('div', {
                class: 'alert-message warning',
                role: 'status'
            }, [_('DNS activation is pending. Use Reapply DNS rules to try again.')]) : null,
            E('div', { class: 'cbi-section', style: 'margin-bottom:1.5rem' }, [
                E('table', { class: 'table' }, E('tbody', {}, settings))
            ]),
            E('div', { class: 'cbi-section', style: 'margin-bottom:1.5rem' }, [
                E('h3', {}, _('Services')),
                services.length ? E('table', { class: 'table' }, E('tbody', {}, services)) :
                    E('p', {}, _('No services configured.')),
                actions('flex-start', [
                    action('block_all', _('Block all'), null, 'negative'),
                    action('allow_all', _('Allow all'), null, 'positive')
                ])
            ].filter(Boolean)),
            E('div', { class: 'cbi-section', style: 'margin-bottom:1.5rem' }, [
                E('h3', {}, _('DNS status')),
                integration.error ? E('p', {}, [integration.error]) : null,
                E('table', { class: 'table' }, E('tbody', {}, [
                    row(_('DNS service'), observed),
                    row(_('Rule files'), runtime.servers_match && runtime.restricted_match ?
                        _('Match settings') : _('Differ from settings')),
                    row(_('Pending action'), integration.pending === 'restart' ? _('Restart DNS service') :
                        integration.pending === 'reload' ? _('Reload DNS rules') : _('None'))
                ])),
                actions('flex-end', [
                    action('reload', _('Reapply DNS rules')),
                    button(_('Refresh status'), () => {
                        this.feedback.textContent = '';
                        return this.refresh();
                    })
                ], 'cbi-page-actions')
            ].filter(Boolean))
        ].filter(Boolean));
    }
});
