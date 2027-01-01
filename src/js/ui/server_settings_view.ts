import { toCanvas } from 'qrcode';
import type {
    ConnUUID,
    v1_shared_context_menu_collection,
    v1_shared_group_change,
} from '../../../protocol/iface/v1/shared.iface';
import template_server_account from '../../templates/server-settings-account.html';
import template_server_config from '../../templates/server-settings-config.html';
import template_server_groups from '../../templates/server-settings-groups.html';
import template_server_uploads from '../../templates/server-settings-uploads.html';
import type { AppEngine } from '../app/types';
import { ServerState, type ClientEngine } from '../client/types';
import { hydrate_template } from './dom';
import { open_confirm_modal } from './modals/confirm_modal';
import type { WindowManager } from './window_manager';
import { resolve_asset_url } from '../client/client_engine';

const KNOWN_PROTOCOL_PERMISSIONS = [
    'createRoom',
    'renameRoom',
    'removeRoom',
    'createUser',
    'renameUser',
    'removeUser',
    'renameServer',
    'serverConfig',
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
    'createPrivateRoom',
    'manageStage',
    'postAnnouncement',
];

export interface ServerSettingsViewDeps {
    app: AppEngine;
    is_electron: boolean;
    get_window_manager: (profile_id: ConnUUID) => WindowManager | undefined;
}

export interface ServerSettingsView {
    bind_client(client: ClientEngine): () => void;
    dispose(): void;
}

export function mount_server_settings_view(deps: ServerSettingsViewDeps): ServerSettingsView {
    const popup = document.getElementById('popupserver');
    const server_box = document.getElementById('server');
    const close_btn = document.getElementById('serverclose');
    const server_btn = document.getElementById('serverbutton');

    const tab_list = document.getElementById('servertablist');
    const tab_account = document.getElementById('servertabaccount');
    const tab_uploads = document.getElementById('servertabuploads');
    const tab_groups = document.getElementById('servertabgroups');
    const tab_config = document.getElementById('servertabconfig');

    const pane_account = document.getElementById('serverpaneaccount');
    const pane_uploads = document.getElementById('serverpaneuploads');
    const pane_groups = document.getElementById('serverpanegroups');
    const pane_config = document.getElementById('serverpaneconfig');

    const all_tabs = [tab_account, tab_uploads, tab_groups, tab_config].filter(
        (t): t is HTMLElement => t !== null,
    );
    const all_panes = [pane_account, pane_uploads, pane_groups, pane_config].filter(
        (p): p is HTMLElement => p !== null,
    );

    let selected_group: string | null = null;
    let active_pane_id = 'serverpaneaccount';
    let uploading_file = false;

    const get_active_client = (): ClientEngine | null => {
        return deps.app.get_active_client() ?? deps.app.get_clients()[0] ?? null;
    };

    const activate_tab = (target_pane_id: string): void => {
        active_pane_id = target_pane_id;
        for (const tab of all_tabs) {
            tab.classList.toggle('selected', tab.dataset.link === target_pane_id);
        }
        for (const pane of all_panes) {
            pane.style.display = pane.id === target_pane_id ? '' : 'none';
        }
    };

    for (const tab of all_tabs) {
        tab.onclick = () => {
            if (tab.dataset.link) {
                activate_tab(tab.dataset.link);
                if (tab.dataset.link === 'serverpaneuploads') {
                    get_active_client()?.send.list_uploads();
                }
            }
        };
    }

    const collect_context_menu_permissions = (
        menus: v1_shared_context_menu_collection,
    ): string[] => {
        const out: string[] = [];
        const groups = Object.values(menus) as Array<Array<{ permission_required?: string }> | undefined>;
        for (const list of groups) {
            if (!Array.isArray(list)) continue;
            for (const item of list) {
                if (item.permission_required) {
                    out.push(item.permission_required);
                }
            }
        }
        return out;
    };

    const render = (): void => {
        if (!popup || !server_box) return;
        for (const pane of all_panes) {
            pane.replaceChildren();
        }
        const existing_disconnected = server_box.querySelector('.server-disconnected-note');
        if (existing_disconnected) existing_disconnected.remove();

        const client = get_active_client();
        if (!client || client.get_state() !== ServerState.CONNECTED) {
            if (tab_list) tab_list.style.display = 'none';
            for (const pane of all_panes) pane.style.display = 'none';
            const note = document.createElement('p');
            note.className = 'server-disconnected-note';
            note.textContent = 'Connect to a server to view server settings.';
            server_box.appendChild(note);
            return;
        }

        if (tab_list) tab_list.style.display = '';
        const cid = client.profile_id;
        const wm = deps.get_window_manager(cid);

        const can_create = client.has_permission('createGroup');
        const can_update =
            client.has_permission('updateGroup') || client.has_permission('setGroupPerm');
        const can_remove = client.has_permission('removeGroup');
        const show_groups_tab = can_create || can_update || can_remove;

        const cfg = client.get_server_config();
        const show_config_tab = Boolean(
            cfg && (client.has_permission('serverConfig') || client.has_permission('renameServer')),
        );

        if (tab_groups) tab_groups.style.display = show_groups_tab ? '' : 'none';
        if (tab_config) tab_config.style.display = show_config_tab ? '' : 'none';

        if (
            (active_pane_id === 'serverpanegroups' && !show_groups_tab) ||
            (active_pane_id === 'serverpaneconfig' && !show_config_tab)
        ) {
            active_pane_id = 'serverpaneaccount';
        }
        activate_tab(active_pane_id);

        if (pane_account) {
            const { root: panel } = hydrate_template(template_server_account, { client: cid });

            const name_inp = panel.querySelector<HTMLInputElement>('.server-account-name-input');
            const name_btn = panel.querySelector<HTMLButtonElement>('.server-account-name-btn');
            if (name_inp) name_inp.value = client.get_self_user_name();
            if (name_inp && name_btn) {
                name_btn.onclick = () => {
                    const uid = client.get_self_user_id();
                    const val = name_inp.value.trim();
                    if (uid && val) client.send.update_user(uid, val);
                };
            }

            const state_disabled = panel.querySelector<HTMLElement>('.server-2fa-disabled-state');
            const state_pending = panel.querySelector<HTMLElement>('.server-2fa-pending-state');
            const state_enabled = panel.querySelector<HTMLElement>('.server-2fa-enabled-state');
            const pending_2fa = client.get_pending_two_factor();

            if (client.get_two_factor_enabled()) {
                if (state_enabled) state_enabled.style.display = '';
                const pass_inp = panel.querySelector<HTMLInputElement>('.server-2fa-disable-pass');
                const code_inp = panel.querySelector<HTMLInputElement>('.server-2fa-disable-code');
                const disable_btn = panel.querySelector<HTMLButtonElement>('.server-2fa-disable-btn');
                if (pass_inp && code_inp && disable_btn) {
                    disable_btn.onclick = () => {
                        if (pass_inp.value && code_inp.value.trim()) {
                            client.send.disable_two_factor(pass_inp.value, code_inp.value.trim());
                        }
                    };
                }
            } else if (pending_2fa) {
                if (state_pending) state_pending.style.display = '';
                const qr_canvas = panel.querySelector<HTMLCanvasElement>('.server-2fa-qr-canvas');
                const secret_p = panel.querySelector<HTMLElement>('.server-2fa-secret-text');
                const confirm_inp = panel.querySelector<HTMLInputElement>('.server-2fa-confirm-input');
                const confirm_btn = panel.querySelector<HTMLButtonElement>('.server-2fa-confirm-btn');
                if (qr_canvas) {
                    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
                    void toCanvas(qr_canvas, pending_2fa.otpauth_uri, { width: 180 });
                }
                if (secret_p) {
                    secret_p.textContent = `Manual setup key: ${pending_2fa.secret}`;
                }
                if (confirm_inp && confirm_btn) {
                    confirm_btn.onclick = () => {
                        if (confirm_inp.value.trim()) {
                            client.send.confirm_two_factor_setup(confirm_inp.value.trim());
                        }
                    };
                }
            } else {
                if (state_disabled) state_disabled.style.display = '';
                const setup_btn = panel.querySelector<HTMLButtonElement>('.server-2fa-setup-btn');
                if (setup_btn) {
                    setup_btn.onclick = () => client.send.begin_two_factor_setup();
                }
            }

            const devices_list = panel.querySelector<HTMLElement>('.server-devices-list');
            if (devices_list) {
                const session_id = client.get_session_conn_uuid();
                for (const dev of client.get_devices()) {
                    const row = document.createElement('div');
                    row.className = 'window-row-between';
                    const is_this = dev.conn_id === session_id;
                    const lbl = document.createElement('span');
                    lbl.textContent = `${dev.device.client} (${dev.device.os}, ${dev.device.type})${is_this ? ' [This session]' : ''}`;
                    const revoke_btn = document.createElement('button');
                    revoke_btn.type = 'button';
                    revoke_btn.className = 'window-btn window-btn-destructive';
                    revoke_btn.textContent = 'Revoke';
                    revoke_btn.onclick = () => client.send.revoke_device(dev.conn_id);
                    row.append(lbl, revoke_btn);
                    devices_list.appendChild(row);
                }
            }
            const old_pw_inp = panel.querySelector<HTMLInputElement>('.server-pw-old');
            const new_pw_inp = panel.querySelector<HTMLInputElement>('.server-pw-new');
            const pw_code_inp = panel.querySelector<HTMLInputElement>('.server-pw-code');
            const pw_btn = panel.querySelector<HTMLButtonElement>('.server-pw-btn');
            if (old_pw_inp && new_pw_inp && pw_code_inp && pw_btn) {
                pw_btn.onclick = () => {
                    if (old_pw_inp.value && new_pw_inp.value) {
                        const code = pw_code_inp.value.trim() || undefined;
                        client.send.change_password(old_pw_inp.value, new_pw_inp.value, code);
                        old_pw_inp.value = '';
                        new_pw_inp.value = '';
                        pw_code_inp.value = '';
                    }
                };
            }

            const del_pw_inp = panel.querySelector<HTMLInputElement>('.server-del-pass');
            const del_code_inp = panel.querySelector<HTMLInputElement>('.server-del-code');
            const del_btn = panel.querySelector<HTMLButtonElement>('.server-del-btn');
            if (del_pw_inp && del_code_inp && del_btn) {
                del_btn.onclick = () => {
                    if (!del_pw_inp.value) return;
                    const pw = del_pw_inp.value;
                    const code = del_code_inp.value.trim() || undefined;
                    popup.style.display = 'none';
                    if (wm) {
                        open_confirm_modal(
                            wm,
                            cid,
                            'Delete Account',
                            'Are you sure you want to permanently delete your account and all messages/uploads? This cannot be undone.',
                            'Delete Account',
                            () => {
                                client.send.delete_account(pw, code);
                            },
                        );
                    }
                };
            }
            pane_account.appendChild(panel);
        }

        if (pane_uploads) {
            const { root: panel } = hydrate_template(template_server_uploads, { client: cid });
            const file_inp = panel.querySelector<HTMLInputElement>('.server-upload-file-input');
            const upload_btn = panel.querySelector<HTMLButtonElement>('.server-upload-btn');
            const clear_avatar_btn = panel.querySelector<HTMLButtonElement>('.server-clear-avatar-btn');
            const uploads_list = panel.querySelector<HTMLElement>('.server-uploads-list');
            if (file_inp && upload_btn) {
                upload_btn.disabled = uploading_file;
                upload_btn.onclick = () => {
                    const file = file_inp.files?.[0];
                    if (!file || uploading_file) return;
                    uploading_file = true;
                    upload_btn.disabled = true;
                    const batch_id = `settings-upload-${Date.now()}`;
                    const unsub = client.on('client:upload_batch_complete', (ev) => {
                        if (ev.batch_id !== batch_id) return;
                        unsub();
                        uploading_file = false;
                        upload_btn.disabled = false;
                        file_inp.value = '';
                        client.send.list_uploads();
                    });
                    void client.dispatch({
                        type: 'CLIENT_UPLOAD_FILES',
                        files: [file],
                        batch_id,
                    });
                };
            }

            if (clear_avatar_btn) {
                clear_avatar_btn.onclick = () => client.send.set_avatar(null);
            }
            if (uploads_list) {
                for (const up of client.get_uploads()) {
                    const row = document.createElement('div');
                    row.className = 'window-row-between';
                    const info = document.createElement('div');
                    info.className = 'window-hstack';
                    const thumb = document.createElement('img');
                    thumb.className = 'server-upload-thumb';
                    thumb.alt = up.file_name;
                    thumb.width = 32;
                    thumb.height = 32;
                    thumb.style.objectFit = 'cover';
                    thumb.src = resolve_asset_url(client.hostname, deps.is_electron, up.path);
                    const lbl = document.createElement('span');
                    lbl.textContent = up.file_name;
                    info.append(thumb, lbl);
                    const actions = document.createElement('div');
                    actions.className = 'window-hstack';
                    const set_av_btn = document.createElement('button');
                    set_av_btn.type = 'button';
                    set_av_btn.className = 'window-btn';
                    set_av_btn.textContent = 'Set Avatar';
                    set_av_btn.onclick = () => client.send.set_avatar(up.path);
                    actions.appendChild(set_av_btn);
                    if (
                        client.has_permission('serverConfig') ||
                        client.has_permission('renameServer')
                    ) {
                        const set_srv_btn = document.createElement('button');
                        set_srv_btn.type = 'button';
                        set_srv_btn.className = 'window-btn';
                        set_srv_btn.textContent = 'Set Server Icon';
                        set_srv_btn.onclick = () => client.send.set_server_image(up.path);
                        actions.appendChild(set_srv_btn);
                    }
                    const del_btn = document.createElement('button');
                    del_btn.type = 'button';
                    del_btn.className = 'window-btn window-btn-destructive';
                    del_btn.textContent = 'Delete';
                    del_btn.onclick = () => client.send.delete_upload(up.path);
                    actions.appendChild(del_btn);
                    row.append(info, actions);
                    uploads_list.appendChild(row);
                }
            }
            pane_uploads.appendChild(panel);
        }

        if (pane_groups && show_groups_tab) {
            const { root: panel } = hydrate_template(template_server_groups, { client: cid });
            const create_sec = panel.querySelector<HTMLElement>('.server-create-group-section');
            const manage_sec = panel.querySelector<HTMLElement>('.server-manage-groups-section');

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
                const granted = new Set(groups_map[current_group] ?? []);
                if (can_remove && remove_btn) {
                    remove_btn.style.display = '';
                    remove_btn.onclick = () => {
                        popup.style.display = 'none';
                        if (wm) {
                            open_confirm_modal(
                                wm,
                                cid,
                                'Delete Group',
                                `Are you sure you want to delete group "${current_group}"? This cannot be undone.`,
                                'Delete Group',
                                () => {
                                    client.send.remove_group(current_group);
                                },
                            );
                        }
                    };
                }
                if (perms_list) {
                    const all_perms = new Set([
                        ...KNOWN_PROTOCOL_PERMISSIONS,
                        ...collect_context_menu_permissions(client.get_context_menus()),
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
            pane_groups.appendChild(panel);
        }

        if (pane_config && cfg && show_config_tab) {
            const { root: panel } = hydrate_template(template_server_config, { client: cid });
            const warn = panel.querySelector<HTMLElement>('.server-config-restart-warn');
            if (warn && cfg.restart_required) {
                warn.style.display = '';
            }

            const sname_inp = panel.querySelector<HTMLInputElement>('.server-cfg-name-input');
            const sname_btn = panel.querySelector<HTMLButtonElement>('.server-cfg-name-btn');
            if (sname_inp) sname_inp.value = client.get_server_name();
            if (sname_inp && sname_btn) {
                sname_btn.onclick = () => client.send.set_server_name(sname_inp.value);
            }

            const motd_inp = panel.querySelector<HTMLInputElement>('.server-cfg-motd-input');
            const motd_btn = panel.querySelector<HTMLButtonElement>('.server-cfg-motd-btn');
            if (motd_inp) motd_inp.value = client.get_server_motd();
            if (motd_inp && motd_btn) {
                motd_btn.onclick = () => client.send.set_server_motd(motd_inp.value);
            }

            const admin_sec = panel.querySelector<HTMLElement>('.server-cfg-admin-section');
            if (admin_sec && client.has_permission('serverConfig')) {
                admin_sec.style.display = '';
                const grav_sel = admin_sec.querySelector<HTMLSelectElement>('.server-cfg-gravatar-select');
                if (grav_sel) {
                    grav_sel.value = cfg.gravatar_fallback ?? 'monsterid';
                    grav_sel.onchange = () => client.send.set_gravatar_fallback(grav_sel.value);
                }

                const inf_sel = admin_sec.querySelector<HTMLSelectElement>('.server-cfg-infinite-select');
                if (inf_sel) {
                    const none_opt = document.createElement('option');
                    none_opt.value = '';
                    none_opt.textContent = 'Disabled';
                    inf_sel.appendChild(none_opt);
                    for (const g of Object.keys(client.get_server_groups())) {
                        const o = document.createElement('option');
                        o.value = g;
                        o.textContent = g;
                        inf_sel.appendChild(o);
                    }
                    inf_sel.value = cfg.infinite_signup ?? '';
                    inf_sel.onchange = () => client.send.set_infinite_signup(inf_sel.value || null);
                }

                const dom_inp = admin_sec.querySelector<HTMLInputElement>('.server-cfg-domain-input');
                const port_inp = admin_sec.querySelector<HTMLInputElement>('.server-cfg-port-input');
                const ext_btn = admin_sec.querySelector<HTMLButtonElement>('.server-cfg-ext-btn');
                if (dom_inp) dom_inp.value = cfg.external_domain ?? '';
                if (port_inp) port_inp.value = cfg.external_port != null ? String(cfg.external_port) : '';
                if (dom_inp && port_inp && ext_btn) {
                    ext_btn.onclick = () => {
                        const d = dom_inp.value.trim() || null;
                        const p = port_inp.value.trim() ? Number(port_inp.value.trim()) : null;
                        client.send.set_external_address(d, Number.isFinite(p) ? p : null);
                    };
                }

                const stor_sel = admin_sec.querySelector<HTMLSelectElement>('.server-cfg-storage-select');
                if (stor_sel) {
                    const storage_options =
                        cfg.available_storage && cfg.available_storage.length > 0
                            ? cfg.available_storage
                            : ['json', 'sqlite'];
                    for (const s of storage_options) {
                        const o = document.createElement('option');
                        o.value = s;
                        o.textContent = s;
                        stor_sel.appendChild(o);
                    }
                    stor_sel.value = cfg.storage;
                    stor_sel.onchange = () => client.send.set_storage(stor_sel.value);
                }

                const plugins_list = admin_sec.querySelector<HTMLElement>('.server-cfg-plugins-list');
                if (plugins_list) {
                    const all_plugins = new Set([
                        ...(cfg.available_plugins ?? []),
                        ...cfg.plugins,
                    ]);
                    for (const pl of all_plugins) {
                        const pl_row = document.createElement('div');
                        pl_row.className = 'window-row-between';
                        const pl_lbl = document.createElement('label');
                        pl_lbl.textContent = `Plugin: ${pl}`;
                        const pl_cb = document.createElement('input');
                        pl_cb.type = 'checkbox';
                        pl_cb.checked = cfg.plugins.includes(pl);
                        pl_cb.onchange = () => client.send.set_plugin_enabled(pl, pl_cb.checked);
                        pl_row.append(pl_lbl, pl_cb);
                        plugins_list.appendChild(pl_row);
                    }
                }
            }
            pane_config.appendChild(panel);
        }
    };
    const refresh_if_open = (profile_id?: ConnUUID): void => {
        if (!popup || popup.style.display === 'none') return;
        if (profile_id && get_active_client()?.profile_id !== profile_id) return;
        render();
    };
    if (server_btn && popup) {
        server_btn.onclick = () => {
            const is_open = popup.style.display !== 'none';
            if (is_open) {
                popup.style.display = 'none';
            } else {
                if (active_pane_id === 'serverpaneuploads') {
                    get_active_client()?.send.list_uploads();
                }
                render();
                popup.style.display = '';
            }
        };
    }
    if (close_btn && popup) {
        close_btn.onclick = () => {
            popup.style.display = 'none';
        };
    }
    if (popup) {
        popup.onclick = (e: MouseEvent) => {
            if (e.target === popup) {
                popup.style.display = 'none';
            }
        };
    }
    const unsub_active = deps.app.on('app:clients_changed', () => {
        refresh_if_open();
    });
    const bind_client = (client: ClientEngine): (() => void) => {
        const cid = client.profile_id;
        const client_unsubs = [
            client.on('client:state_changed', () => refresh_if_open(cid)),
            client.on('client:permissions_changed', () => refresh_if_open(cid)),
            client.on('client:server_meta_changed', () => refresh_if_open(cid)),
            client.on('client:users_updated', () => refresh_if_open(cid)),
            client.on('client:devices_updated', () => refresh_if_open(cid)),
            client.on('client:uploads_updated', () => refresh_if_open(cid)),
            client.on('client:two_factor_status_changed', () => refresh_if_open(cid)),
            client.on('client:auth_challenge', ({ kind }) => {
                if (kind === 'two_factor_setup') {
                    refresh_if_open(cid);
                }
            }),
        ];
        return () => {
            for (const u of client_unsubs) u();
        };
    };
    return {
        bind_client,
        dispose: () => {
            unsub_active();
        },
    };
}