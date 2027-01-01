import template_add_server from '../../templates/app-add-server.html';
import type { AppEngine } from '../app/types';
import { hydrate_template, type SingleSlot } from './dom';

export interface AddServerViewDeps {
    app: AppEngine;
    slot: SingleSlot;
}

export interface AddServerView {
    set_visible(visible: boolean): void;
    dispose(): void;
}
type AddServerRefKey = 'form' | 'host';

export function mount_add_server_view(deps: AddServerViewDeps): AddServerView {
    const { root, refs } = hydrate_template<AddServerRefKey>(template_add_server, {});
    const form = refs.form as HTMLFormElement;
    const host_input = refs.host as HTMLInputElement;

    form.onsubmit = (e: Event) => {
        e.preventDefault();
        void deps.app.dispatch({
            type: 'APP_ADD_CLIENT',
            raw_hostname: host_input.value,
            remember_password: false,
            autoconnect: false,
            activate: true,
        });
    };

    deps.slot.mount(root, () => {
        form.onsubmit = null;
    });

    return {
        set_visible: (visible: boolean) => {
            root.style.display = visible ? '' : 'none';
            if (visible) {
                host_input.focus();
            }
        },
        dispose: () => {
            deps.slot.clear();
        },
    };
}
