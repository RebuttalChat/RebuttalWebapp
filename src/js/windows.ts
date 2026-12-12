import * as QRCode from 'qrcode';
import {
    type v1_shared_custom_window,
    type v1_shared_ui_button,
    type v1_shared_ui_node,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import { type RebuttalClientInternal } from './types';

import template_overlay from '../templates/window-overlay.html';
import template_selector from '../templates/window-selector.html';
import template_edit_message from '../templates/local-window-edit-message.html';
import template_create_room from '../templates/local-window-create-room.html';
import template_invite from '../templates/local-window-invite.html';
import template_rename_room from '../templates/local-window-rename-room.html';
import template_user_group from '../templates/local-window-user-group.html';
import template_confirm from '../templates/local-window-confirm.html';

interface CustomWindowEntry {
    window: v1_shared_custom_window;
    auto_focus: boolean;
    unread_update: boolean;
}

export interface LocalWindowAction {
    label: string;
    style?: 'default' | 'suggested' | 'destructive';
    closeWindow?: boolean;
    on_click: () => void;
}

export interface LocalWindowSpec {
    title: string;
    width?: number;
    body: HTMLElement;
    actions?: LocalWindowAction[];
}

export interface WindowManager {
    present(window: v1_shared_custom_window): void;
    present_local(spec: LocalWindowSpec): void;
    close(windowid: string): void;
    hide_overlay(): void;

    open_edit_message(current_text: string, on_save: (new_text: string) => void): void;
    open_create_room(
        default_position: number,
        on_create: (name: string, room_type: 'text' | 'voice', position: number) => void,
    ): void;
    open_create_invite(
        groups: string[],
        on_request_invite: (group_name: string) => void,
    ): void;
    set_invite_result(invite_url: string): void;

    open_rename_room(current_name: string, on_rename: (new_name: string) => void): void;
    open_set_user_group(
        user_name: string,
        groups: string[],
        on_apply: (group_name: string) => void,
    ): void;
    open_confirm(
        title: string,
        prompt: string,
        confirm_label: string,
        on_confirm: (checked: boolean) => void,
        checkbox_label?: string,
    ): void;

}

export function create_window_manager(
    client: RebuttalClientInternal,
): WindowManager {
    const windows = new Map<string, CustomWindowEntry>();
    const order: string[] = [];
    let active_window_id: string | null = null;

    let backdrop_el: HTMLElement | null = null;
    let card_el: HTMLElement | null = null;
    let title_el: HTMLElement | null = null;
    let bell_btn: HTMLButtonElement | null = null;
    let body_host: HTMLElement | null = null;
    let actions_bar: HTMLElement | null = null;
    let sidebar_list_el: HTMLDivElement | null = null;

    let active_invite_result_box: HTMLElement | null = null;
    let active_invite_url_el: HTMLElement | null = null;
    let active_invite_canvas: HTMLCanvasElement | null = null;

    function ensure_overlay_dom(): void {
        if (backdrop_el && backdrop_el.parentElement === client.el.core_view) {
            return;
        }
        if (getComputedStyle(client.el.core_view).position === 'static') {
            client.el.core_view.style.position = 'relative';
        }

        backdrop_el = client.get_or_reconstitute(
            `${client.connection_id}-window-backdrop`,
            template_overlay,
            { client: client.connection_id },
        );

        card_el = backdrop_el.querySelector('.window-card');
        title_el = backdrop_el.querySelector('.window-title');
        bell_btn = backdrop_el.querySelector('.window-bell-btn');
        body_host = backdrop_el.querySelector('.window-body');
        actions_bar = backdrop_el.querySelector('.window-actions');
        const close_btn = backdrop_el.querySelector<HTMLButtonElement>('.window-close-btn');

        if (bell_btn) {
            bell_btn.onclick = () => {
                if (!active_window_id) return;
                const entry = windows.get(active_window_id);
                if (!entry) return;
                entry.auto_focus = !entry.auto_focus;
                sync_bell_button(entry.auto_focus);
                rebuild_sidebar_rows();
            };
        }
        if (close_btn) {
            close_btn.onclick = () => hide_overlay();
        }
        backdrop_el.onclick = (e: MouseEvent) => {
            if (e.target === backdrop_el) {
                hide_overlay();
            }
        };


        if (backdrop_el.parentElement !== client.el.core_view) {
            client.el.core_view.appendChild(backdrop_el);
        }
    }

    function sync_bell_button(auto_focus: boolean): void {
        if (!bell_btn) return;
        const theme = client.get_app().get_settings().get_theme();
        const icon_file = auto_focus ? 'bellon.svg' : 'belloff.svg';
        bell_btn.setAttribute('aria-pressed', auto_focus ? 'true' : 'false');
        bell_btn.classList.toggle('muted', !auto_focus);
        const img = bell_btn.querySelector('img');
        if (img) {
            img.dataset.src = icon_file;
            img.src = `img/${theme}/${icon_file}`;
        }
        bell_btn.title = auto_focus
            ? 'Auto-focus when updated'
            : "Muted";
    }

    function rebuild_sidebar_rows(): void {
        if (!sidebar_list_el || sidebar_list_el.parentElement !== client.el.room_list) {
            sidebar_list_el = document.createElement('div');
            sidebar_list_el.className = 'plugin-window-list';
            client.el.room_list.appendChild(sidebar_list_el);
        }

        const valid_ids = new Set(order.map((w) => `${client.connection_id}-plugin-window-${w}-selector`));
        for (const child of [...sidebar_list_el.children]) {
            if (!valid_ids.has(child.id)) {
                child.remove();
            }
        }

        sidebar_list_el.style.display = order.length === 0 ? 'none' : '';

        for (const wid of order) {
            const entry = windows.get(wid);
            if (!entry) continue;

            const row = client.get_or_reconstitute(
                `${client.connection_id}-plugin-window-${wid}-selector`,
                template_selector,
                { client: client.connection_id, windowid: wid },
            );

            row.classList.toggle('selected', active_window_id === wid);
            row.classList.toggle('unread', entry.unread_update);

            const icon = row.querySelector<HTMLImageElement>('.plugin-window-icon');
            if (icon) {
                const theme = client.get_app().get_settings().get_theme();
                const icon_file = entry.auto_focus ? 'settingbutton.svg' : 'belloff.svg';
                icon.dataset.src = icon_file;
                icon.src = `img/${theme}/${icon_file}`;
            }

            const label = row.querySelector('.room-selector-text');
            if (label) {
                label.textContent = entry.window.title;
            }

            row.onclick = () => focus_window(wid);
            if (row.parentElement !== sidebar_list_el) {
                sidebar_list_el.appendChild(row);
            }
        }
    }

    function hide_overlay(): void {
        active_window_id = null;
        active_invite_result_box = null;
        active_invite_url_el = null;
        active_invite_canvas = null;
        if (backdrop_el) {
            backdrop_el.style.display = 'none';
        }
        rebuild_sidebar_rows();
        client.populate_room_list();
    }

    function close(windowid: string): void {
        windows.delete(windowid);
        const idx = order.indexOf(windowid);
        if (idx >= 0) {
            order.splice(idx, 1);
        }
        if (active_window_id === windowid) {
            hide_overlay();
        } else {
            rebuild_sidebar_rows();
        }
    }

    function focus_window(windowid: string): void {
        const entry = windows.get(windowid);
        if (!entry) return;

        ensure_overlay_dom();
        if (!backdrop_el || !card_el || !title_el || !body_host || !actions_bar) return;

        entry.unread_update = false;
        active_window_id = windowid;

        for (const el of client.el.room_list.querySelectorAll('.room-selector.selected')) {
            el.classList.remove('selected');
        }
        rebuild_sidebar_rows();

        title_el.textContent = entry.window.title;
        if (bell_btn) {
            bell_btn.style.display = '';
        }
        sync_bell_button(entry.auto_focus);

        const clamped_width = Math.min(860, Math.max(320, entry.window.width ?? 460));
        card_el.style.width = `${clamped_width}px`;

        body_host.replaceChildren();
        actions_bar.replaceChildren();

        const getters = new Map<string, () => string>();
        const collect_all = (): { [key: string]: string } => {
            const out: { [key: string]: string } = {};
            for (const [k, fn] of getters.entries()) {
                out[k] = fn();
            }
            return out;
        };

        const emit_input = (inputid: string, value: string): void => {
            client.send.window_input(entry.window.window_id, inputid, value, collect_all());
        };

        body_host.appendChild(render_node(entry.window.body, getters, emit_input));

        const actions = entry.window.actions ?? [];
        if (actions.length > 0) {
            for (const btn_spec of actions) {
                actions_bar.appendChild(build_button(btn_spec, emit_input));
            }
            actions_bar.style.display = 'flex';
        } else {
            actions_bar.style.display = 'none';
        }

        backdrop_el.style.display = 'flex';
    }

    function present_local(spec: LocalWindowSpec): void {
        ensure_overlay_dom();
        if (!backdrop_el || !card_el || !title_el || !body_host || !actions_bar) return;

        active_window_id = null;
        for (const el of client.el.room_list.querySelectorAll('.plugin-window-selector.selected')) {
            el.classList.remove('selected');
        }

        title_el.textContent = spec.title;
        if (bell_btn) {
            bell_btn.style.display = 'none';
        }

        const clamped_width = Math.min(860, Math.max(320, spec.width ?? 440));
        card_el.style.width = `${clamped_width}px`;

        body_host.replaceChildren(spec.body);
        actions_bar.replaceChildren();
        const actions = spec.actions ?? [];
        if (actions.length > 0) {
            for (const act of actions) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.textContent = act.label;
                btn.className = 'window-btn window-btn-' + (act.style ?? 'default');
                btn.onclick = () => {

                    act.on_click();
                    if (act.closeWindow) {
                        hide_overlay();
                    }
                };
                actions_bar.appendChild(btn);
            }
            actions_bar.style.display = 'flex';
        } else {
            actions_bar.style.display = 'none';
        }
        backdrop_el.style.display = 'flex';
    }
    function open_edit_message(
        current_text: string,
        on_save: (new_text: string) => void,
    ): void {
        const body = client.reconstitute(template_edit_message, {
            client: client.connection_id,
        });
        const textarea = body.querySelector<HTMLTextAreaElement>('textarea'); if (textarea) {
            textarea.value = current_text;
        }
        const commit = () => {
            if (!textarea) return;
            on_save(textarea.value);
            hide_overlay();
        };
        if (textarea) {
            textarea.onkeydown = (e: KeyboardEvent) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    commit();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    hide_overlay();
                }
            };
        }
        present_local({
            title: 'Edit Message',
            width: 460,
            body,
            actions: [
                {
                    label: 'Cancel',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
                },
                {
                    label: 'Save',
                    style: 'suggested',
                    closeWindow: false,
                    on_click: commit,
                },
            ],
        });
        textarea?.focus();
    }
    function open_create_room(
        default_position: number,
        on_create: (name: string, room_type: 'text' | 'voice', position: number) => void,
    ): void {
        const body = client.reconstitute(template_create_room, {
            client: client.connection_id,
        });
        const name_input = body.querySelector<HTMLInputElement>('input[type="text"]'); const type_select = body.querySelector('select');
        const pos_input = body.querySelector<HTMLInputElement>('input[type="number"]'); if (pos_input) {
            pos_input.value = String(default_position);
        }
        const commit = () => {
            const name = name_input?.value.trim() ?? '';
            if (!name) return;
            const room_type = type_select?.value === 'voice' ? 'voice' : 'text';
            const pos = pos_input ? parseInt(pos_input.value, 10) || 0 : default_position;
            on_create(name, room_type, pos);
            hide_overlay();
        };
        if (name_input) {
            name_input.onkeydown = (e: KeyboardEvent) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commit();
                }
            };
        }
        present_local({
            title: 'Create Room',
            width: 420,
            body,
            actions: [
                {
                    label: 'Cancel',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
                },
                {
                    label: 'Create',
                    style: 'suggested',
                    closeWindow: false,
                    on_click: commit,
                },
            ],
        });
        name_input?.focus();
    }
    function open_create_invite(
        groups: string[],
        on_request_invite: (group_name: string) => void,
    ): void {
        const body = client.reconstitute(template_invite, {
            client: client.connection_id,
        });
        const group_select = body.querySelector('select');
        active_invite_result_box = body.querySelector('.window-section');
        active_invite_url_el = body.querySelector('.window-text-monospace');
        active_invite_canvas = body.querySelector('canvas');
        if (group_select) {
            for (const g of groups) {
                const opt = document.createElement('option');
                opt.value = g;
                opt.textContent = g;
                group_select.appendChild(opt);
            }
        }
        present_local({
            title: 'Create User Invite',
            width: 440,
            body,
            actions: [
                {
                    label: 'Close',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
                },
                {
                    label: 'Generate Invite',
                    style: 'suggested',
                    closeWindow: false,
                    on_click: () => {
                        const chosen = group_select?.value ?? '';
                        if (chosen) {
                            on_request_invite(chosen);
                        }
                    },
                },
            ],
        });
    }
    function set_invite_result(invite_url: string): void {
        if (!active_invite_result_box || !active_invite_url_el || !active_invite_canvas) {
            return;
        }
        active_invite_result_box.style.display = '';
        active_invite_url_el.textContent = invite_url;
        active_invite_url_el.onclick = () => {
            void navigator.clipboard.writeText(invite_url);
        };
        // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
        QRCode.toCanvas(active_invite_canvas, invite_url).catch((err) => {
            console.log('Unable to generate QR code ' + err);
        });
    }
    function open_rename_room(
        current_name: string,
        on_rename: (new_name: string) => void,
    ): void {
        const body = client.reconstitute(template_rename_room, {
            client: client.connection_id,
        });
        const input = body.querySelector<HTMLInputElement>('input[type="text"]'); if (input) {
            input.value = current_name;
        }
        const commit = () => {
            const next = input?.value.trim() ?? '';
            if (!next) return;
            on_rename(next);
            hide_overlay();
        };
        if (input) {
            input.onkeydown = (e: KeyboardEvent) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commit();
                }
            };
        }
        present_local({
            title: 'Rename Room',
            width: 400,
            body,
            actions: [
                {
                    label: 'Cancel',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
                },
                {
                    label: 'Rename',
                    style: 'suggested',
                    closeWindow: false,
                    on_click: commit,
                },
            ],
        });
        input?.focus();
    }
    function open_set_user_group(
        user_name: string,
        groups: string[],
        on_apply: (group_name: string) => void,
    ): void {
        const body = client.reconstitute(template_user_group, {
            client: client.connection_id,
        });
        const text = body.querySelector('.window-text');
        const select = body.querySelector('select');
        if (text) {
            text.textContent = 'Assign group for ' + user_name + ':';
        }

        if (select) {
            for (const g of groups) {
                const opt = document.createElement('option');
                opt.value = g;
                opt.textContent = g;
                select.appendChild(opt);
            }
        }
        present_local({
            title: 'Set User Group',
            width: 400,
            body,
            actions: [
                {
                    label: 'Cancel',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
                },
                {
                    label: 'Apply',
                    style: 'suggested',
                    closeWindow: true,
                    on_click: () => {
                        if (select?.value) {
                            on_apply(select.value);
                        }
                    },
                },
            ],
        });
    }
    function open_confirm(
        title: string,
        prompt: string,
        confirm_label: string,
        on_confirm: (checked: boolean) => void,
        checkbox_label?: string,
    ): void {
        const body = client.reconstitute(template_confirm, {
            client: client.connection_id,
        });
        const text = body.querySelector<HTMLElement>('.window-text');
        if (text) {
            text.textContent = prompt;
        }

        const check_row = body.querySelector<HTMLElement>('.window-confirm-check-row');
        const check_label = body.querySelector<HTMLElement>('.window-confirm-check-label');
        const checkbox = body.querySelector<HTMLInputElement>('input[type="checkbox"]');
        if (checkbox_label && check_row && check_label) {
            check_label.textContent = checkbox_label;
            check_row.style.display = '';
        }

        present_local({
            title,
            width: checkbox_label ? 420 : 400,
            body,
            actions: [
                {
                    label: 'Cancel',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
                },
                {
                    label: confirm_label,
                    style: 'destructive',
                    closeWindow: true,
                    on_click: () => {
                        on_confirm(checkbox?.checked ?? false);
                    },
                },
            ],
        });
    }

    function build_button(
        spec: v1_shared_ui_button,
        emit_input: (inputid: string, value: string) => void,
    ): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = spec.label;
        btn.className = 'window-btn window-btn-' + (spec.style ?? 'default');
        btn.onclick = () => {
            emit_input(spec.id, 'clicked');
            if (spec.close_window && active_window_id) {
                close(active_window_id);
            }
        };
        return btn;
    }
    function wrap_labeled(label?: string): HTMLDivElement {
        const box = document.createElement('div');
        box.className = 'window-field';
        if (label) {
            const lbl = document.createElement('label');
            lbl.className = 'window-label';
            lbl.textContent = label;
            box.appendChild(lbl);
        }
        return box;
    }
    function render_node(
        node: v1_shared_ui_node,
        getters: Map<string, () => string>,
        emit_input: (inputid: string, value: string) => void,
    ): HTMLElement {
        switch (node.type) {
            case 'vstack': {
                const div = document.createElement('div');
                div.className = 'window-vstack';
                if (node.spacing !== undefined) div.style.gap = String(node.spacing) + 'px';
                for (const child of node.children) {
                    div.appendChild(render_node(child, getters, emit_input));
                }
                return div;
            }
            case 'hstack': {
                const div = document.createElement('div');
                div.className = 'window-hstack';
                if (node.spacing !== undefined) div.style.gap = String(node.spacing) + 'px';
                for (const child of node.children) {
                    div.appendChild(render_node(child, getters, emit_input));
                }
                return div;
            }

            case 'section': {
                const outer = document.createElement('div');
                outer.className = 'window-section';
                if (node.title) {
                    const h = document.createElement('div');
                    h.className = 'window-section-title';
                    h.textContent = node.title;
                    outer.appendChild(h);
                }
                if (node.description) {
                    const desc = document.createElement('div');
                    desc.className = 'window-section-desc';
                    desc.textContent = node.description;
                    outer.appendChild(desc);
                }
                const frame = document.createElement('div');
                frame.className = 'window-section-body';
                for (const child of node.children) {
                    frame.appendChild(render_node(child, getters, emit_input));
                }
                outer.appendChild(frame);
                return outer;
            }
            case 'text': {
                const p = document.createElement('div');
                p.className = 'window-text window-text-' + (node.style ?? 'body');
                p.textContent = node.content;
                return p;
            }
            case 'image': {
                const img = document.createElement('img');
                img.className = 'window-image';
                img.src = node.url;
                img.alt = '';
                if (node.width) img.style.maxWidth = String(node.width) + 'px';
                if (node.height) img.style.maxHeight = String(node.height) + 'px';
                return img;
            }

            case 'divider': {
                const hr = document.createElement('hr');
                hr.className = 'window-divider';
                return hr;
            }
            case 'textinput': {
                const row = wrap_labeled(node.label);
                const trigger = node.trigger ?? 'submit';
                if (node.multiline) {
                    const ta = document.createElement('textarea');
                    ta.rows = 3;
                    ta.placeholder = node.placeholder ?? '';
                    ta.value = node.value ?? '';
                    getters.set(node.id, () => ta.value);
                    if (trigger === 'change') ta.oninput = () => emit_input(node.id, ta.value);
                    row.appendChild(ta);
                } else {
                    const inp = document.createElement('input');
                    inp.type = node.secret ? 'password' : 'text';
                    inp.placeholder = node.placeholder ?? '';
                    inp.value = node.value ?? '';
                    getters.set(node.id, () => inp.value);
                    if (trigger === 'change') {
                        inp.oninput = () => emit_input(node.id, inp.value);
                    } else {
                        inp.onkeydown = (e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                emit_input(node.id, inp.value);
                            }
                        };
                    }
                    row.appendChild(inp);
                }
                return row;
            }
            case 'numberinput': {
                const row = wrap_labeled(node.label);
                const inp = document.createElement('input');
                inp.type = 'number';
                if (node.min !== undefined) inp.min = String(node.min);
                if (node.max !== undefined) inp.max = String(node.max);
                if (node.step !== undefined) inp.step = String(node.step);
                inp.value = String(node.value ?? 0);
                getters.set(node.id, () => inp.value);
                inp.onchange = () => emit_input(node.id, inp.value);
                row.appendChild(inp);
                return row;
            }
            case 'slider': {
                const row = wrap_labeled(node.label);
                const wrap = document.createElement('div');
                wrap.className = 'window-hstack';
                const inp = document.createElement('input');
                inp.type = 'range';
                inp.min = String(node.min);
                inp.max = String(node.max);
                inp.step = String(node.step ?? 0.01);
                inp.value = String(node.value);
                inp.style.flex = '1';
                const val_lbl = document.createElement('span');
                val_lbl.textContent = String(node.value);
                if (node.show_value === false) val_lbl.style.display = 'none';
                getters.set(node.id, () => inp.value);
                inp.oninput = () => {
                    val_lbl.textContent = inp.value;
                };
                inp.onchange = () => emit_input(node.id, inp.value);
                wrap.append(inp, val_lbl);
                row.appendChild(wrap);
                return row;
            }
            case 'color': {
                const row = document.createElement('div');
                row.className = 'window-row-between';
                if (node.label) {
                    const lbl = document.createElement('span');
                    lbl.textContent = node.label;
                    row.appendChild(lbl);
                }
                const inp = document.createElement('input');
                inp.type = 'color';
                inp.value = node.value.slice(0, 7);
                getters.set(node.id, () => inp.value);
                inp.onchange = () => emit_input(node.id, inp.value);
                row.appendChild(inp);
                return row;
            }
            case 'toggle': {
                const row = document.createElement('div');
                row.className = 'window-row-between';
                const left = document.createElement('div');
                const lbl = document.createElement('div');
                lbl.textContent = node.label;
                left.appendChild(lbl);
                if (node.description) {
                    const desc = document.createElement('div');
                    desc.className = 'window-section-desc';
                    desc.textContent = node.description;
                    left.appendChild(desc);
                }
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = node.value;
                getters.set(node.id, () => (cb.checked ? 'true' : 'false'));
                cb.onchange = () => emit_input(node.id, cb.checked ? 'true' : 'false');
                row.append(left, cb);
                return row;
            }
            case 'select':
            case 'userselect':
            case 'roomselect': {
                const row = wrap_labeled(node.label);
                const sel = document.createElement('select');
                const opts: { label: string; value: string }[] = [];
                if (node.type === 'select') {
                    opts.push(...node.options);
                } else if (node.type === 'userselect') {
                    if (node.allow_none) opts.push({ label: 'None', value: '' });
                    const sorted = [...client.get_user_list()].sort((a, b) =>
                        a.name.localeCompare(b.name),
                    );
                    for (const u of sorted) opts.push({ label: u.name, value: u.id });
                } else {
                    if (node.allow_none) opts.push({ label: 'None', value: '' });
                    const filter = node.room_type ?? 'any';
                    for (const r of client.get_room_list()) {
                        if (filter === 'any' || r.type === filter) {
                            opts.push({ label: r.name, value: r.id });
                        }
                    }
                }
                for (const o of opts) {
                    const opt_el = document.createElement('option');
                    opt_el.value = o.value;
                    opt_el.textContent = o.label;
                    sel.appendChild(opt_el);
                }
                if (node.value) sel.value = node.value;
                getters.set(node.id, () => sel.value);
                sel.onchange = () => emit_input(node.id, sel.value);
                row.appendChild(sel);
                return row;
            }
            case 'button': {
                return build_button(
                    {
                        id: node.id,
                        label: node.label,
                        style: node.style,
                        close_window: node.close_window,
                    },
                    emit_input,
                );
            }
        }
    }
    function present(window: v1_shared_custom_window): void {
        const wid = window.window_id;
        const currently_open =
            backdrop_el !== null &&
            backdrop_el.style.display !== 'none' &&
            active_window_id === wid;
        const existing = windows.get(wid);
        let should_focus = false;
        if (existing) {
            existing.window = window;
            if (!existing.auto_focus && !currently_open) {
                existing.unread_update = true;
            } else {
                existing.unread_update = false;
                should_focus = true;
            }
        } else {
            order.push(wid);
            windows.set(wid, {
                window,
                auto_focus: true,
                unread_update: false,
            });
            should_focus = true;
        }
        rebuild_sidebar_rows();
        if (should_focus || currently_open) {
            focus_window(wid);
        }
    }
    return {
        present,
        present_local,
        close,
        hide_overlay,
        open_edit_message,
        open_create_room,
        open_create_invite,
        set_invite_result,
        open_rename_room,
        open_set_user_group,
        open_confirm,
    };
}