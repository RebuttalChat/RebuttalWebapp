import { type v1_shared_group_change } from 'rebuttal-protocol/iface/v1/shared.iface';
import { type RebuttalApp, type RebuttalClient } from './types';
import template_server_groups from '../templates/server-settings-groups.html';

const known_protocol_permissions = [
    'createRoom',
    'renameRoom',
    'removeRoom',
    'createUser',
    'renameUser',
    'removeUser',
    'renameServer',
    'inviteUser',
    'inviteUserAny',
    'noInviteFor',
    'joinVoiceRoom',
    'sendMessage',
    'changeMessage',
    'removeMessage',
    'setUserGroup',
    'setGroupPerm',
    'createGroup',
    'updateGroup',
    'removeGroup',
];

let active_render_fn: (() => void) | null = null;

export function refresh_server_settings_ui(): void {
    const popup = document.getElementById('popupserver');
    if (popup && popup.style.display !== 'none' && active_render_fn) {
        active_render_fn();
    }
}

export function init_server_settings_ui(app: RebuttalApp, server_btn: HTMLElement): void {
    const popup = document.getElementById('popupserver');
    const server_box = document.getElementById('server');
    const close_btn = document.getElementById('serverclose');
    if (!popup || !server_box) return;

    let selected_group: string | null = null;

    const get_active_client = (): RebuttalClient | null => {
        const active_id = app.get_active_tab();
        if (active_id) {
            return app.get_client(active_id);
        }
        const first = app.get_all_clients().next();
        return first.done ? null : first.value;
    };

    const has_perm = (client: RebuttalClient, perm: string): boolean => {
        return client.get_user_permissions().includes(perm);
    };

    const render = (): void => {
        for (const child of [...server_box.children]) {
            if (child.id !== 'serverclose') {
                child.remove();
            }
        }

        const client = get_active_client();
        if (!client) {
            const note = document.createElement('p');
            note.textContent = 'Connect to a server to view server settings.';
            server_box.appendChild(note);
            return;
        }

        const panel = app.reconstitute(template_server_groups, {
            client: client.get_connection_id(),
        });

        const can_create = has_perm(client, 'createGroup');
        const can_update = has_perm(client, 'updateGroup') || has_perm(client, 'setGroupPerm');
        const can_remove = has_perm(client, 'removeGroup');

        const create_sec = panel.querySelector<HTMLElement>('.server-create-group-section');
        const manage_sec = panel.querySelector<HTMLElement>('.server-manage-groups-section');
        const no_perms_note = panel.querySelector<HTMLElement>('.server-no-perms-note');

        if (!can_create && !can_update && !can_remove) {
            if (no_perms_note) no_perms_note.style.display = '';
            server_box.appendChild(panel);
            return;
        }

        // 1. Create Group
        if (can_create && create_sec) {
            create_sec.style.display = '';
            const name_inp = create_sec.querySelector<HTMLInputElement>('.server-new-group-name');
            const create_btn = create_sec.querySelector<HTMLButtonElement>('.server-create-group-btn');

            const commit_create = () => {
                const name = name_inp?.value.trim() ?? '';
                if (!name) return;
                client.send.create_group(name);
                selected_group = name;
                if (name_inp) name_inp.value = '';
            };

            if (create_btn) create_btn.onclick = commit_create;
            if (name_inp) {
                name_inp.onkeydown = (e: KeyboardEvent) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commit_create();
                    }
                };
            }
        }

        // 2. Manage / Delete Group
        const groups_map = client.get_server_groups();
        const group_names = Object.keys(groups_map);

        if ((can_update || can_remove) && manage_sec && group_names.length > 0) {
            manage_sec.style.display = '';
            const group_sel = manage_sec.querySelector<HTMLSelectElement>('.server-group-select');
            const remove_btn = manage_sec.querySelector<HTMLButtonElement>('.server-remove-group-btn');
            const perms_list = manage_sec.querySelector<HTMLElement>('.server-group-perms-list');
            const add_perm_row = manage_sec.querySelector<HTMLElement>('.server-add-perm-row');
            const custom_perm_inp = manage_sec.querySelector<HTMLInputElement>('.server-custom-perm-input');
            const add_perm_btn = manage_sec.querySelector<HTMLButtonElement>('.server-add-perm-btn');

            if (!selected_group || !(selected_group in groups_map)) {
                selected_group = group_names[0];
            }

            if (group_sel) {
                for (const g of group_names) {
                    const opt = document.createElement('option');
                    opt.value = g;
                    opt.textContent = g;
                    group_sel.appendChild(opt);
                }
                group_sel.value = selected_group;
                group_sel.onchange = () => {
                    selected_group = group_sel.value;
                    render();
                };
            }

            const current_group = selected_group;
            const granted = new Set<string>(groups_map[current_group] ?? []);

            if (can_remove && remove_btn) {
                remove_btn.style.display = '';
                remove_btn.onclick = () => {
                    popup.style.display = 'none';
                    client.get_window_manager()?.open_confirm(
                        'Delete Group',
                        'Are you sure you want to delete group "' + current_group + '"? This cannot be undone.',
                        'Delete Group',
                        () => {
                            client.send.remove_group(current_group);
                        },
                    );
                };
            }

            if (perms_list) {
                const all_perms = new Set<string>([
                    ...known_protocol_permissions,
                    ...client.get_context_menu_permissions(),
                    ...granted,
                ]);
                for (const perm of all_perms) {

                    const row = document.createElement('div');
                    row.className = 'window-row-between';

                    const lbl = document.createElement('label');
                    lbl.textContent = perm;

                    const cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.checked = granted.has(perm);
                    cb.disabled = !can_update;
                    cb.onchange = () => {
                        const change: v1_shared_group_change = cb.checked
                            ? { add: perm, remove: undefined }
                            : { add: undefined, remove: perm };
                        client.send.update_group(current_group, [change]);
                    };

                    row.append(lbl, cb);
                    perms_list.appendChild(row);
                }
            }

            if (can_update && add_perm_row && custom_perm_inp && add_perm_btn) {
                add_perm_row.style.display = '';
                const commit_add_perm = () => {
                    const p = custom_perm_inp.value.trim();
                    if (!p) return;
                    client.send.update_group(current_group, [{ add: p, remove: undefined }]);
                    custom_perm_inp.value = '';
                };
                add_perm_btn.onclick = commit_add_perm;
                custom_perm_inp.onkeydown = (e: KeyboardEvent) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commit_add_perm();
                    }
                };
            }
        }

        server_box.appendChild(panel);
    };

    active_render_fn = render;

    server_btn.onclick = () => {
        const is_open = popup.style.display !== 'none';
        if (is_open) {
            popup.style.display = 'none';
        } else {
            render();
            popup.style.display = '';
        }
    };

    if (close_btn) {
        close_btn.onclick = () => {
            popup.style.display = 'none';
        };
    }
}
