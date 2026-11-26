'use strict';
'require view';
'require rpc';

const listServices = rpc.declare({
    object: 'parental',
    method: 'list_services',
    reject: true
});

const saveServices = rpc.declare({
    object: 'parental',
    method: 'save_services',
    params: ['revision', 'services'],
    reject: true
});

const canSave = rpc.declare({
    object: 'session',
    method: 'access',
    params: ['scope', 'object', 'function'],
    expect: { access: false }
});

function checked(result) {
    if (result?.success !== true)
        throw new Error(result?.error || _('Parental controls did not return a valid response.'));

    return result;
}

function button(label, click, tone) {
    return E('button', {
        type: 'button',
        class: 'btn cbi-button' + (tone ? ' cbi-button-' + tone : ''),
        click
    }, [label]);
}

return view.extend({
    handleSave: null,
    handleSaveApply: null,
    handleReset: null,

    load: function() {
        return Promise.all([listServices().then(checked),
            canSave('ubus', 'parental', 'save_services')]);
    },

    render: function([state, writable]) {
        this.writable = writable;
        this.feedback = E('p', { role: 'status' });
        this.rows = E('div');
        this.page = E('div', {}, [
            E('style', {}, [
                '.parental-service-entry { margin-bottom: 1rem; }',
                '.parental-service-entry + .parental-service-entry {',
                '  border-top: 1px solid var(--border-color-medium, #777);',
                '  padding-top: 1rem;',
                '}'
            ]),
            E('h2', {}, _('Parental Service Editor')),
            E('p', {}, [_('Enter one domain per line. A domain also covers its subdomains.')]),
            this.feedback,
            this.rows
        ]);

        if (writable) {
            this.page.append(
                button(_('Add service'), () => {
                    const entry = this.addRow({ id: '', name: '', domains: [] });
                    entry.name.focus();
                }, 'positive'),
                E('div', { class: 'cbi-page-actions', style: 'margin-top:.75rem' }, [
                    button(_('Discard changes'), () => this.reset(this.original), 'negative'),
                    '\u00a0',
                    button(_('Save & Apply'), () => this.save(), 'apply')
                ])
            );
        }

        this.reset(state);
        return this.page;
    },

    reset: function(state) {
        this.original = state;
        this.entries = [];
        this.rows.replaceChildren();
        this.feedback.textContent = '';

        for (const service of state.services)
            this.addRow(service);
    },

    addRow: function(service) {
        const name = E('input', {
            type: 'text', maxlength: 80, class: 'cbi-input-text'
        });
        const domains = E('textarea', {
            rows: 5, class: 'cbi-input-textarea',
            style: 'display:block;width:100%;margin-top:.35rem;font-family:monospace'
        });

        name.value = service.name;
        domains.value = service.domains.join('\n');
        name.readOnly = domains.readOnly = !this.writable;

        const entry = { id: service.id, name, domains };
        this.entries.push(entry);

        const section = E('div', { class: 'parental-service-entry cbi-section' }, [
            E('label', {}, [_('Service name'), ' ', name]),
            E('label', { style: 'display:block;margin:.5rem 0 .55rem' }, [
                _('Domains'), domains
            ])
        ]);

        if (this.writable) {
            section.append(button(_('Remove service'), () => {
                this.entries = this.entries.filter(item => item !== entry);
                section.remove();
            }, 'negative'));
        }

        this.rows.append(section);
        return entry;
    },

    save: async function() {
        if (this.busy)
            return;

        this.busy = true;
        const controls = this.page.querySelectorAll('button, input, textarea');
        for (const control of controls)
            control.disabled = true;

        try {
            const services = this.entries.map(entry => ({
                id: entry.id,
                name: entry.name.value,
                domains: entry.domains.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
            }));

            this.feedback.textContent = _('Applying changes…');
            checked(await saveServices(this.original.revision, services));
            this.reset(checked(await listServices()));
            this.feedback.textContent = _('Changes applied.');
        }
        catch (error) {
            this.feedback.textContent = error.message;
        }
        finally {
            for (const control of controls)
                control.disabled = false;
            this.busy = false;
        }
    }
});
