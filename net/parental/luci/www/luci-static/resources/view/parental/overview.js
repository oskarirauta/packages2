'use strict';
'require view';
'require rpc';
'require ui';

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
    reload: declare('reload'),
    list_services: declare('list_services'),
    save_services: declare('save_services', ['revision', 'services'])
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
            ';align-items:center;flex-wrap:wrap;gap:.65rem;margin:0'
    }, children.filter(Boolean));
}

function row(label, value) {
    return E('tr', { class: 'tr' }, [
        E('th', { class: 'td', scope: 'row', style: 'width:36%;padding-block:.7rem' }, [label]),
        E('td', { class: 'td', style: 'text-align:right;padding-block:.7rem' },
            Array.isArray(value) ? value : [value])
    ]);
}

return view.extend({
    handleSave: null,
    handleSaveApply: null,
    handleReset: null,

    render: function() {
        this.feedback = E('p', { role: 'status', 'aria-live': 'polite', style: 'min-height:1.4em;margin:.5rem 0' });
        this.content = E('div');
        const page = E('div', {}, [
            E('h2', {}, _('Parental Controls')),
            E('p', {}, _('Manage network-wide DNS restrictions. Changes take effect immediately.')),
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
        if (this.busy || this.editorOpen)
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

    openEditor: async function(id) {
        if (this.busy || this.editorOpen)
            return;

        this.editorOpen = true;
        try {
            const snapshot = requireSuccess(await calls.list_services());
            const service = id == null ? null : snapshot.services.find(s => s.id === id);
            if (id != null && !service)
                throw new Error(_('Service no longer exists. Refresh status and try again.'));

            this.showEditor(snapshot, service);
        }
        catch (error) {
            this.editorOpen = false;
            this.feedback.textContent = error.message;
            await this.refresh();
        }
    },

    showEditor: function(snapshot, service) {
        const name = E('input', {
            id: 'parental-edit-name', type: 'text', maxlength: 80,
            class: 'cbi-input-text', style: 'width:100%;box-sizing:border-box'
        });
        const domains = E('textarea', {
            id: 'parental-edit-domains', rows: 8, spellcheck: 'false',
            class: 'cbi-input-textarea',
            style: 'width:100%;box-sizing:border-box;resize:vertical;font-family:monospace'
        });
        name.value = service?.name || '';
        domains.value = service?.domains.join('\n') || '';

        const feedback = E('p', { role: 'status', 'aria-live': 'polite', style: 'margin:.75rem 0' });
        const close = () => {
            this.editorOpen = false;
            ui.hideModal();
        };
        let saving = false;
        const submit = async remove => {
            if (saving)
                return;

            const entry = { id: service?.id || '', name: name.value.trim(),
                domains: domains.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean) };
            if (!remove && (!entry.name || !entry.domains.length)) {
                feedback.textContent = _('Enter a service name and at least one domain.');
                return;
            }

            const submitted = snapshot.services.map(s => ({ id: s.id, name: s.name, domains: s.domains }));
            if (service) {
                const index = submitted.findIndex(s => s.id === service.id);
                if (remove)
                    submitted.splice(index, 1);
                else
                    submitted[index] = entry;
            }
            else {
                submitted.push(entry);
            }

            saving = true;
            for (const control of [name, domains, cancel, save, removeButton].filter(Boolean))
                control.disabled = true;
            feedback.textContent = _('Applying changes…');
            try {
                requireSuccess(await calls.save_services(snapshot.revision, submitted));
                close();
                this.feedback.textContent = _('Changes applied.');
                await this.refresh();
            }
            catch (error) {
                feedback.textContent = error.message;
            }
            finally {
                saving = false;
                for (const control of [name, domains, cancel, save, removeButton].filter(Boolean))
                    control.disabled = false;
            }
        };
        const cancel = button(_('Cancel'), close);
        const save = button(_('Save & Apply'), () => submit(false), 'apply');
        const removeButton = service ? button(_('Remove service'), () => {
            feedback.replaceChildren(E('span', {}, _('Remove this service and its domain rules?')), actions('flex-start', [
                button(_('Cancel'), () => { feedback.textContent = ''; }),
                button(_('Confirm removal'), () => submit(true), 'remove')
            ]));
        }, 'remove') : null;

        ui.showModal(service ? _('Edit service') : _('Add service'), [
            E('div', { style: 'display:grid;gap:.5rem;margin:1rem 0' }, [
                E('label', { for: name.id }, _('Service name')), name
            ]),
            E('div', { style: 'display:grid;gap:.5rem;margin:1rem 0' }, [
                E('label', { for: domains.id }, _('Domains')), domains,
                E('div', { class: 'cbi-value-description' }, _('Enter one domain per line. A domain also covers its subdomains.'))
            ]),
            feedback,
            E('div', { class: 'right', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;margin-top:1.25rem' }, [
                E('div', {}, removeButton ? [removeButton] : []),
                actions('flex-end', [cancel, save])
            ])
        ]);
        name.focus();
    },

    controls: function(state) {
        const config = state.config;
        const integration = state.integration;
        const runtime = integration.runtime || {};
        const ready = integration.configured === true;
        const matched = runtime.servers_match && runtime.restricted_match;
        const observedReady = ready && matched && !integration.pending && runtime.dnsmasq_running === true;
        const action = (method, label, arg, tone) =>
            ready && this.permissions[method] ? button(label, () => this.run(method, arg), tone) : null;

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
                E('strong', {}, config.enabled ? _('Enabled') : _('Disabled')),
                action(master, config.enabled ? _('Disable') : _('Enable'), null, config.enabled ? 'negative' : 'positive')
            ])),
            row(_('YouTube Restricted Mode'), ready && this.permissions.restricted ? actions('flex-end', [
                mode,
                button(_('Apply'), () => this.run('restricted', mode.value), 'apply')
            ]) : modeLabel(config.restricted.configured))
        ];

        if (config.restricted.effective !== config.restricted.configured)
            settings.push(row(_('YouTube policy from settings'),
                modeLabel(config.restricted.effective)));

        const canEdit = ready && this.permissions.list_services && this.permissions.save_services;
        const services = config.services.map(service => {
            const method = service.enabled ? 'unblock' : 'block';

            return row(service.name, actions('flex-end', [
                E('span', { style: 'margin-inline-end:.4rem' }, service.enabled ?
                    (config.enabled ? _('Blocked by settings') : _('Block selected (paused)')) : _('Not selected')),
                action(method, service.enabled ? _('Allow') : _('Block'), service.id,
                    service.enabled ? 'positive' : 'negative'),
                canEdit ? button(_('Edit'), () => this.openEditor(service.id), 'edit') : null
            ]));
        });

        const observed = runtime.dnsmasq_running == null ? _('Unknown') :
            runtime.dnsmasq_running ? _('Running') : _('Stopped');

        return E('div', {}, [
            !ready ? E('div', { class: 'alert-message warning', role: 'status' },
                [_('DNS integration is not configured. See the package README for setup instructions.')]) : null,
            ready && integration.pending ? E('div', {
                class: 'alert-message warning',
                role: 'status'
            }, [_('DNS activation is pending. Use Reapply DNS rules to try again.')]) : null,
            E('div', { class: 'cbi-section', style: 'margin-bottom:1.5rem' }, [
                E('h3', {}, _('General settings')),
                E('table', { class: 'table' }, E('tbody', {}, settings)),
                E('p', { style: 'margin:.75rem 0 0' }, [E('a', {
                    href: 'https://www.youtube.com/check_content_restrictions', target: '_blank', rel: 'noopener noreferrer'
                }, _('Check YouTube content restrictions'))])
            ]),
            E('div', { class: 'cbi-section', style: 'margin-bottom:1.5rem' }, [
                E('h3', {}, _('Services')),
                services.length ? E('table', { class: 'table' }, E('tbody', {}, services)) :
                    E('p', {}, _('No services configured.')),
                E('div', { style: 'margin-top:1rem' }, actions('flex-start', [
                    action('block_all', _('Block all'), null, 'negative'),
                    action('allow_all', _('Allow all'), null, 'positive'),
                    canEdit ? button(_('Add service'), () => this.openEditor(null), 'add') : null
                ]))
            ].filter(Boolean)),
            E('div', { class: 'cbi-section', style: 'margin-bottom:1.5rem' }, [
                E('h3', {}, _('DNS status')),
                integration.error ? E('p', {}, [integration.error]) : null,
                E('table', { class: 'table' }, E('tbody', {}, [
                    row(_('DNS service'), observed),
                    row(_('Activation status'), observedReady ? _('Rule files match; DNS running') : _('Not confirmed')),
                    row(_('Rule files'), matched ?
                        _('Match settings') : _('Differ from settings')),
                    row(_('Pending action'), integration.pending === 'restart' ? _('Restart DNS service') :
                        integration.pending === 'reload' ? _('Reload DNS rules') : _('None'))
                ])),
                E('div', { style: 'margin-top:1rem' }, actions('flex-end', [
                    action('reload', _('Reapply DNS rules')),
                    button(_('Refresh status'), () => {
                        this.feedback.textContent = '';
                        return this.refresh();
                    })
                ]))
            ].filter(Boolean))
        ].filter(Boolean));
    }
});
