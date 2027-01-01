import type {
    v1_shared_custom_window,
    v1_shared_ui_button,
    v1_shared_ui_node,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import template_overlay from '../../templates/window-overlay.html';
import template_selector from '../../templates/window-selector.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import { hydrate_template, type HydratedTemplate } from './dom';

type WindowOverlayRefKey =
    | 'card'
    | 'title'
    | 'bell-btn'
    | 'bell-icon'
    | 'close-btn'
    | 'close-icon'
    | 'body'
    | 'actions';

type WindowSelectorRefKey = 'selector-icon' | 'selector-text';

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
    close(window_id: string): void;
    hide_overlay(): void;
    dispose(): void;
}

export interface WindowManagerDeps {
    app: AppEngine;
    client: ClientEngine;
    core_view: HTMLElement;
    room_list: HTMLElement;
}

export function create_window_manager(deps: WindowManagerDeps): WindowManager {
    const windows = new Map<string, CustomWindowEntry>();
    const order: string[] = [];
    const selector_nodes = new Map<string, HydratedTemplate<WindowSelectorRefKey>>();
    let active_window_id: string | null = null;

    let overlay: HydratedTemplate<WindowOverlayRefKey> | null = null;
    let sidebar_list_el: HTMLDivElement | null = null;

    function sync_bell_button(auto_focus: boolean): void {
        if (!overlay) return;
        const { refs } = overlay;
        const theme = deps.app.get_settings().theme;
        const icon_file = auto_focus ? 'bellon.svg' : 'belloff.svg';
        const bell_btn = refs['bell-btn'];
        const bell_icon = refs['bell-icon'] as HTMLImageElement;

        bell_btn.setAttribute('aria-pressed', auto_focus ? 'true' : 'false');
        bell_btn.classList.toggle('muted', !auto_focus);
        bell_icon.dataset.src = icon_file;
        bell_icon.src = `img/${theme}/${icon_file}`;
        bell_btn.title = auto_focus ? 'Auto-focus when updated' : 'Muted';
    }

    function ensure_overlay(): HydratedTemplate<WindowOverlayRefKey> {
        if (overlay && overlay.root.parentElement === deps.core_view) {
            return overlay;
        }
        if (getComputedStyle(deps.core_view).position === 'static') {
            deps.core_view.style.position = 'relative';
        }

        const theme = deps.app.get_settings().theme;
        overlay = hydrate_template<WindowOverlayRefKey>(template_overlay, {
            profile: deps.client.profile_id,
            theme,
        });

        overlay.refs['bell-btn'].onclick = () => {
            if (!active_window_id) return;
            const entry = windows.get(active_window_id);
            if (!entry) return;
            entry.auto_focus = !entry.auto_focus;
            sync_bell_button(entry.auto_focus);
            rebuild_sidebar_rows();
        };

        overlay.refs['close-btn'].onclick = () => hide_overlay();
        overlay.root.onclick = (e: MouseEvent) => {
            if (e.target === overlay?.root) {
                hide_overlay();
            }
        };

        deps.core_view.appendChild(overlay.root);
        return overlay;
    }

    function rebuild_sidebar_rows(): void {
        if (!sidebar_list_el || sidebar_list_el.parentElement !== deps.room_list) {
            sidebar_list_el = document.createElement('div');
            sidebar_list_el.className = 'plugin-window-list';
            deps.room_list.appendChild(sidebar_list_el);
        }

        const header_id = `${deps.client.profile_id}-plugin-window-header`;
        let header = document.getElementById(header_id);
        if (!header) {
            header = document.createElement('div');
            header.id = header_id;
            header.className = 'room-section-header';
            const title = document.createElement('span');
            title.textContent = 'Windows';
            header.appendChild(title);
            sidebar_list_el.prepend(header);
        }

        const valid_ids = new Set([
            header_id,
            ...order.map((w) => `${deps.client.profile_id}-plugin-window-${w}-selector`),
        ]);
        for (const child of [...sidebar_list_el.children]) {
            if (!valid_ids.has(child.id)) {
                child.remove();
            }
        }

        sidebar_list_el.style.display = order.length === 0 ? 'none' : '';
        const theme = deps.app.get_settings().theme;

        for (const wid of order) {
            const entry = windows.get(wid);
            if (!entry) continue;

            let hydrated = selector_nodes.get(wid);
            if (!hydrated) {
                hydrated = hydrate_template<WindowSelectorRefKey>(template_selector, {
                    profile: deps.client.profile_id,
                    windowid: wid,
                });
                selector_nodes.set(wid, hydrated);
            }
            const { root: row } = hydrated;

            row.classList.toggle('selected', active_window_id === wid);
            row.classList.toggle('unread', entry.unread_update);

            const icon = row.querySelector<HTMLImageElement>('.plugin-window-icon');
            if (icon) {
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
        if (overlay) {
            overlay.root.style.display = 'none';
            overlay.refs.body.replaceChildren();
            overlay.refs.actions.replaceChildren();
        }
        rebuild_sidebar_rows();
    }

    function close(window_id: string): void {
        windows.delete(window_id);
        selector_nodes.delete(window_id);
        const idx = order.indexOf(window_id);
        if (idx >= 0) {
            order.splice(idx, 1);
        }
        if (active_window_id === window_id) {
            hide_overlay();
        } else {
            rebuild_sidebar_rows();
        }
    }

    function build_button(
        spec: v1_shared_ui_button,
        emit_input: (input_id: string, value: string) => void,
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
        emit_input: (input_id: string, value: string) => void,
    ): HTMLElement {
        switch (node.type) {
            case 'vstack': {
                const div = document.createElement('div');
                div.className = 'window-vstack';
                if (node.spacing !== undefined) div.style.gap = `${node.spacing}px`;
                for (const child of node.children) {
                    div.appendChild(render_node(child, getters, emit_input));
                }
                return div;
            }
            case 'hstack': {
                const div = document.createElement('div');
                div.className = 'window-hstack';
                if (node.spacing !== undefined) div.style.gap = `${node.spacing}px`;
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
                if (node.width) img.style.maxWidth = `${node.width} px`;
                if (node.height) img.style.maxHeight = `${node.height} px`;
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
                    const sorted = [...deps.client.get_users()].sort((a, b) =>
                        a.name.localeCompare(b.name),
                    );
                    for (const u of sorted) opts.push({ label: u.name, value: u.id });
                } else {
                    if (node.allow_none) opts.push({ label: 'None', value: '' });
                    const filter = node.room_type ?? 'any';
                    for (const r of deps.client.get_rooms()) {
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
    function focus_window(window_id: string): void {
        const entry = windows.get(window_id);
        if (!entry) return;
        const { root, refs } = ensure_overlay();
        entry.unread_update = false;
        active_window_id = window_id;
        for (const el of deps.room_list.querySelectorAll('.room-selector.selected')) {
            el.classList.remove('selected');
        }
        rebuild_sidebar_rows();
        refs.title.textContent = entry.window.title;
        refs['bell-btn'].style.display = '';
        sync_bell_button(entry.auto_focus);
        const clamped_width = Math.min(860, Math.max(320, entry.window.width ?? 460));
        refs.card.style.width = `${clamped_width} px`;
        refs.body.replaceChildren();
        refs.actions.replaceChildren();
        const getters = new Map<string, () => string>();
        const collect_all = (): { [key: string]: string } => {
            const out: { [key: string]: string } = {};
            for (const [k, fn] of getters.entries()) {
                out[k] = fn();
            }
            return out;
        };
        const emit_input = (input_id: string, value: string): void => {
            deps.client.send.window_input(entry.window.window_id, input_id, value, collect_all());
        };
        refs.body.appendChild(render_node(entry.window.body, getters, emit_input));
        const actions = entry.window.actions ?? [];
        if (actions.length > 0) {
            for (const btn_spec of actions) {
                refs.actions.appendChild(build_button(btn_spec, emit_input));
            }
            refs.actions.style.display = 'flex';
        } else {
            refs.actions.style.display = 'none';
        }
        root.style.display = 'flex';
    }
    function present(window: v1_shared_custom_window): void {
        const wid = window.window_id;
        const currently_open =
            overlay !== null &&
            overlay.root.style.display !== 'none' &&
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
    function present_local(spec: LocalWindowSpec): void {
        const { root, refs } = ensure_overlay();
        active_window_id = null;
        for (const el of deps.room_list.querySelectorAll('.plugin-window-selector.selected')) {
            el.classList.remove('selected');
        }
        refs.title.textContent = spec.title;
        refs['bell-btn'].style.display = 'none';
        const clamped_width = Math.min(860, Math.max(320, spec.width ?? 440));
        refs.card.style.width = `${clamped_width} px`;
        refs.body.replaceChildren(spec.body);
        refs.actions.replaceChildren();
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
                refs.actions.appendChild(btn);
            }
            refs.actions.style.display = 'flex';
        } else {
            refs.actions.style.display = 'none';
        }
        root.style.display = 'flex';
    }
    const on_key_down = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && overlay && overlay.root.style.display !== 'none') {
            hide_overlay();
        }
    };
    window.addEventListener('keydown', on_key_down);
    const unsubs = [
        deps.client.on('client:custom_window', ({ window: win }) => {
            present(win as v1_shared_custom_window);
        }),
        deps.client.on('client:close_custom_window', ({ window_id }) => {
            close(window_id);
        }),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (changed_keys.includes('theme') && overlay) {
                const theme = deps.app.get_settings().theme;
                const close_icon = overlay.refs['close-icon'] as HTMLImageElement;
                close_icon.src = `img/${theme}/cross.svg`;
                if (active_window_id) {
                    const entry = windows.get(active_window_id);
                    if (entry) sync_bell_button(entry.auto_focus);
                }
                rebuild_sidebar_rows();
            }
        }),
    ];
    return {
        present,
        present_local,
        close,
        hide_overlay,
        dispose: () => {
            window.removeEventListener('keydown', on_key_down);
            for (const u of unsubs) u();
            overlay?.root.remove();
            overlay = null;
            sidebar_list_el?.remove();
            windows.clear();
            selector_nodes.clear();
        },
    };
}