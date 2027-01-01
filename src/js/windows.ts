
// eslint-disable-next-line @typescript-eslint/naming-convention
import * as QRCode from 'qrcode';
import {
    UserUUID,
    v1_shared_room,
    v1_shared_room_type,
    v1_shared_user,
    type v1_shared_reacts,
    type v1_shared_custom_window,
    type v1_shared_ui_button,
    type v1_shared_ui_node,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import { type RebuttalClientInternal } from './types';
import emoji_groups from 'unicode-emoji-json/data-by-group.json';
import template_overlay from '../templates/window-overlay.html';
import template_selector from '../templates/window-selector.html';
import template_edit_message from '../templates/local-window-edit-message.html';
import template_create_room from '../templates/local-window-create-room.html';
import template_invite from '../templates/local-window-invite.html';
import template_rename_room from '../templates/local-window-rename-room.html';
import template_user_group from '../templates/local-window-user-group.html';
import template_confirm from '../templates/local-window-confirm.html';
const group_icons: { [slug: string]: string } = {
    smileys_emotion: '😀',
    people_body: '👋',
    animals_nature: '🌿',
    food_drink: '🍕',
    travel_places: '🚀',
    activities: '⚽',
    objects: '💡',
    symbols: '❤️',
    flags: '🏁',
};
const skin_tones = ['\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];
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
        on_create: (name: string, room_type: v1_shared_room_type, position: number) => void,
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
    open_emoji_picker(
        current_react: string | undefined,
        on_select: (emoji: string) => void,
    ): void;
    open_reactions_overview(reacts: v1_shared_reacts): void;
    open_reactions_overview(reacts: v1_shared_reacts): void;
    open_create_private_room(
        users: v1_shared_user[],
        self_id: UserUUID | undefined,
        on_create: (room_type: v1_shared_room_type, members: UserUUID[], room_name?: string) => void,
    ): void;
    open_manage_private_room(
        room: v1_shared_room,
        users: v1_shared_user[],
        self_id: UserUUID | undefined,
        on_invite: (user_ids: UserUUID[]) => void,
        on_remove: (user_id: UserUUID) => void,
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

        const header_id = `${client.connection_id}-plugin-window-header`;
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
            ...order.map((w) => `${client.connection_id}-plugin-window-${w}-selector`),
        ]);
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
        on_create: (name: string, room_type: v1_shared_room_type, position: number) => void,
    ): void {
        const body = client.reconstitute(template_create_room, {
            client: client.connection_id,
        });
        const name_input = body.querySelector<HTMLInputElement>('input[type="text"]');
        const type_select = body.querySelector('select');
        const pos_input = body.querySelector<HTMLInputElement>('input[type="number"]');
        if (pos_input) {
            pos_input.value = String(default_position);
        }
        const commit = () => {
            const name = name_input?.value.trim() ?? '';
            if (!name) return;
            const room_type = type_select?.value;
            const pos = pos_input ? parseInt(pos_input.value, 10) || 0 : default_position;
            on_create(name, room_type as v1_shared_room_type, pos);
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

    function get_skin_variants(base_emoji: string): string[] {
        const parts = base_emoji.split('\u200D');
        const first = [...parts[0]].filter((ch) => ch !== '\uFE0F');
        if (first.length === 0) return [base_emoji];
        const head = first[0];
        const rest = first.slice(1).join('');
        const tail = parts.length > 1 ? '\u200D' + parts.slice(1).join('\u200D') : '';
        return [
            base_emoji,
            ...skin_tones.map((tone) => `${head}${tone}${rest}${tail}`),
        ];
    }

    function open_emoji_picker(
        current_react: string | undefined,
        on_select: (emoji: string) => void,
    ): void {
        const body = document.createElement('div');
        body.className = 'window-vstack';

        const search_input = document.createElement('input');
        search_input.type = 'text';
        search_input.placeholder = 'Search all emojis...';

        const tabs_bar = document.createElement('div');
        tabs_bar.className = 'emoji-picker-tabs';

        const category_label = document.createElement('div');
        category_label.className = 'window-text window-text-caption';

        const grid = document.createElement('div');
        grid.className = 'emoji-picker-grid';

        const tab_buttons: HTMLButtonElement[] = [];
        let active_group_index = 0;

        let active_variant_popover: HTMLElement | null = null;
        const close_variant_popover = () => {
            if (active_variant_popover) {
                active_variant_popover.remove();
                active_variant_popover = null;
            }
        };

        const open_variant_popover = (anchor: HTMLElement, variants: string[]) => {
            close_variant_popover();
            const popover = document.createElement('div');
            popover.className = 'emoji-variant-popover';

            for (const variant of variants) {
                const vbtn = document.createElement('button');
                vbtn.type = 'button';
                vbtn.className = 'window-btn emoji-picker-btn';
                if (current_react === variant) {
                    vbtn.classList.add('window-btn-suggested');
                }
                vbtn.textContent = variant;
                vbtn.onclick = (e: MouseEvent) => {
                    e.stopPropagation();
                    close_variant_popover();
                    on_select(current_react === variant ? '' : variant);
                    hide_overlay();
                };
                popover.appendChild(vbtn);
            }

            body.style.position = 'relative';
            body.appendChild(popover);

            const body_rect = body.getBoundingClientRect();
            const btn_rect = anchor.getBoundingClientRect();
            const pop_rect = popover.getBoundingClientRect();

            const left = Math.max(
                4,
                Math.min(
                    btn_rect.left - body_rect.left,
                    body_rect.width - pop_rect.width - 4,
                ),
            );
            const top = Math.max(
                4,
                btn_rect.top - body_rect.top - pop_rect.height - 4,
            );
            popover.style.left = `${left}px`;
            popover.style.top = `${top}px`;
            active_variant_popover = popover;
        };

        body.addEventListener('click', () => close_variant_popover());
        grid.addEventListener('scroll', () => close_variant_popover());

        const render_emojis = (
            items: { emoji: string; name: string; skin_tone_support?: boolean }[],
            heading: string,
        ) => {
            close_variant_popover();
            category_label.textContent = heading;
            grid.replaceChildren();
            for (const item of items) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'window-btn emoji-picker-btn';
                btn.title = item.name;
                if (current_react === item.emoji) {
                    btn.classList.add('window-btn-suggested');
                }
                btn.textContent = item.emoji;

                let long_press_timer: number | null = null;
                let long_press_triggered = false;

                if (item.skin_tone_support) {
                    btn.classList.add('has-variants');
                    const variants = get_skin_variants(item.emoji);

                    btn.oncontextmenu = (e: MouseEvent) => {
                        e.preventDefault();
                        e.stopPropagation();
                        open_variant_popover(btn, variants);
                    };

                    btn.onpointerdown = (e: PointerEvent) => {
                        if (e.button !== 0) return;
                        long_press_triggered = false;
                        long_press_timer = window.setTimeout(() => {
                            long_press_triggered = true;
                            open_variant_popover(btn, variants);
                        }, 420);
                    };

                    const clear_press = () => {
                        if (long_press_timer !== null) {
                            clearTimeout(long_press_timer);
                            long_press_timer = null;
                        }
                    };
                    btn.onpointerup = clear_press;
                    btn.onpointerleave = clear_press;
                    btn.onpointercancel = clear_press;
                }

                btn.onclick = (e: MouseEvent) => {
                    if (long_press_triggered) {
                        e.preventDefault();
                        e.stopPropagation();
                        long_press_triggered = false;
                        return;
                    }
                    close_variant_popover();
                    on_select(current_react === item.emoji ? '' : item.emoji);
                    hide_overlay();
                };
                grid.appendChild(btn);
            }
            grid.scrollTop = 0;
        };

        const render_block = (index: number) => {
            active_group_index = index;
            const group = emoji_groups[index];
            tab_buttons.forEach((btn, i) => {
                btn.classList.toggle('window-btn-suggested', i === index && search_input.value.trim() === '');
            });
            render_emojis(group.emojis, group.name);
        };

        emoji_groups.forEach((group, index) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'window-btn emoji-picker-tab';
            tab.title = group.name;
            tab.textContent = group_icons[group.slug] ?? group.emojis[0]?.emoji ?? '😀';
            tab.onclick = () => {
                search_input.value = '';
                render_block(index);
            };
            tab_buttons.push(tab);
            tabs_bar.appendChild(tab);
        });

        search_input.oninput = () => {
            const q = search_input.value.trim().toLowerCase();
            if (!q) {
                render_block(active_group_index);
                return;
            }
            tab_buttons.forEach((btn) => btn.classList.remove('window-btn-suggested'));
            const matches = emoji_groups
                .flatMap((g) => g.emojis)
                .filter((e) => e.name.toLowerCase().includes(q));
            render_emojis(matches, `Search results (${matches.length})`);
        };

        render_block(0);
        body.append(search_input, tabs_bar, category_label, grid);

        const actions: LocalWindowAction[] = [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
        ];
        if (current_react) {
            actions.unshift({
                label: `Remove (${current_react})`,
                style: 'destructive',
                closeWindow: true,
                on_click: () => on_select(''),
            });
        }

        present_local({
            title: 'Add Reaction',
            width: 400,
            body,
            actions,
        });
    }

    function open_reactions_overview(reacts: v1_shared_reacts): void {
        const body = document.createElement('div');
        body.className = 'window-vstack';

        const entries = Object.entries(reacts).filter(([, emoji]) => Boolean(emoji));
        if (entries.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'window-text window-text-caption';
            empty.textContent = 'No reactions yet.';
            body.appendChild(empty);
        } else {
            const theme = client.get_app().get_settings().get_theme();
            for (const [user_id, emoji] of entries) {
                const user = client.get_user_by_uuid(user_id);
                const row = document.createElement('div');
                row.className = 'window-row-between';

                const user_info = document.createElement('div');
                user_info.className = 'window-hstack';

                const avatar = document.createElement('img');
                avatar.className = 'plugin-window-icon';
                avatar.style.borderRadius = '50%';
                avatar.src = user?.avatar
                    ? user.avatar
                    : `img/${theme}/avatar.svg`;

                const name = document.createElement('span');
                name.className = 'window-text';
                name.textContent = user ? user.name : '[deleted user]';

                const react_badge = document.createElement('span');
                react_badge.className = 'window-text';
                react_badge.style.fontSize = '1.2em';
                react_badge.textContent = emoji;

                user_info.append(avatar, name);
                row.append(user_info, react_badge);
                body.appendChild(row);
            }
        }

        present_local({
            title: `Reactions (${entries.length})`,
            width: 380,
            body,
            actions: [
                {
                    label: 'Close',
                    style: 'default',
                    closeWindow: true,
                    on_click: () => { },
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
        const prompt_el = body.querySelector('.window-text');
        if (prompt_el) {
            prompt_el.textContent = prompt;
        }
        const checkbox = body.querySelector<HTMLInputElement>('input[type="checkbox"]');
        const checkbox_span = body.querySelector<HTMLElement>('label span');
        if (checkbox && checkbox_label) {
            if (checkbox_span) {
                checkbox_span.textContent = checkbox_label;
            }
        } else if (checkbox) {
            const label_el = checkbox.closest('label');
            if (label_el) {
                label_el.style.display = 'none';
            }
        }

        present_local({
            title,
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
                    label: confirm_label,
                    style: 'destructive',
                    closeWindow: true,
                    on_click: () => {
                        on_confirm(Boolean(checkbox?.checked));
                    },
                },
            ],
        });
    }

    function open_create_private_room(
        users: v1_shared_user[],
        self_id: UserUUID | undefined,
        on_create: (room_type: v1_shared_room_type, members: UserUUID[], room_name?: string) => void,
    ): void {
        const body = document.createElement('div');
        body.className = 'window-vstack';

        const type_field = document.createElement('div');
        type_field.className = 'window-field';
        const type_label = document.createElement('label');
        type_label.className = 'window-label';
        type_label.textContent = 'Room type';
        const type_select = document.createElement('select');
        const opt_text = document.createElement('option');
        opt_text.value = 'text';
        opt_text.textContent = 'Text';
        const opt_voice = document.createElement('option');
        opt_voice.value = 'voice';
        opt_voice.textContent = 'Voice';
        const opt_stage = document.createElement('option');
        opt_stage.value = 'stage';
        opt_stage.textContent = 'Stage';
        const opt_announcement = document.createElement('option');
        opt_announcement.value = 'announcement';
        opt_announcement.textContent = 'Announcement';
        type_select.append(opt_text, opt_voice, opt_stage, opt_announcement);
        type_field.append(type_label, type_select);

        const name_field = document.createElement('div');
        name_field.className = 'window-field';
        const name_label = document.createElement('label');
        name_label.className = 'window-label';
        name_label.textContent = 'Room name (optional — leave blank for DM)';
        const name_input = document.createElement('input');
        name_input.type = 'text';
        name_input.placeholder = 'Optional custom title';
        name_field.append(name_label, name_input);

        const members_field = document.createElement('div');
        members_field.className = 'window-field';
        const members_label = document.createElement('label');
        members_label.className = 'window-label';
        members_label.textContent = 'Select participants';

        const members_list = document.createElement('div');
        members_list.className = 'window-section-body';
        members_list.style.maxHeight = '180px';
        members_list.style.overflowY = 'auto';

        const selected = new Set<UserUUID>();
        const other_users = users.filter((u) => u.id !== self_id && !u.hidden);

        if (other_users.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'window-text window-text-caption';
            empty.textContent = 'No other users available.';
            members_list.appendChild(empty);
        } else {
            for (const user of other_users) {
                const row = document.createElement('label');
                row.className = 'window-hstack';
                row.style.cursor = 'pointer';

                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.onchange = () => {
                    if (cb.checked) {
                        selected.add(user.id);
                    } else {
                        selected.delete(user.id);
                    }
                };

                const name = document.createElement('span');
                name.className = 'window-text';
                name.textContent = user.name;

                row.append(cb, name);
                members_list.appendChild(row);
            }
        }
        members_field.append(members_label, members_list);
        body.append(type_field, name_field, members_field);

        const commit = () => {
            if (selected.size === 0) return;
            const room_type: v1_shared_room_type = type_select.value as v1_shared_room_type;
            const trimmed_name = name_input.value.trim();
            on_create(
                room_type,
                [...selected],
                trimmed_name.length > 0 ? trimmed_name : undefined,
            );
            hide_overlay();
        };

        present_local({
            title: 'Create Private Room',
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
    }

    function open_manage_private_room(
        room: v1_shared_room,
        users: v1_shared_user[],
        self_id: UserUUID | undefined,
        on_invite: (user_ids: UserUUID[]) => void,
        on_remove: (user_id: UserUUID) => void,
    ): void {
        const body = document.createElement('div');
        body.className = 'window-vstack';

        const is_owner = Boolean(self_id && room.owner === self_id);
        const member_set = new Set(room.members);

        const current_section = document.createElement('div');
        current_section.className = 'window-section';
        const current_title = document.createElement('div');
        current_title.className = 'window-section-title';
        current_title.textContent = `Members (${room.members.length})`;
        const current_box = document.createElement('div');
        current_box.className = 'window-section-body';

        for (const member_id of room.members) {
            const u = users.find((user) => user.id === member_id);
            const row = document.createElement('div');
            row.className = 'window-row-between';

            const label = document.createElement('span');
            label.className = 'window-text';
            const suffix = member_id === room.owner ? ' (Owner)' : (member_id === self_id ? ' (You)' : '');
            label.textContent = `${u ? u.name : '[deleted user]'}${suffix}`;
            row.appendChild(label);

            if (is_owner && member_id !== self_id) {
                const kick_btn = document.createElement('button');
                kick_btn.type = 'button';
                kick_btn.className = 'window-btn window-btn-destructive';
                kick_btn.textContent = 'Remove';
                kick_btn.onclick = () => {
                    on_remove(member_id);
                    hide_overlay();
                };
                row.appendChild(kick_btn);
            }
            current_box.appendChild(row);
        }
        current_section.append(current_title, current_box);
        body.appendChild(current_section);

        const candidates = users.filter((u) => !member_set.has(u.id) && !u.hidden);
        const to_invite = new Set<UserUUID>();

        if (candidates.length > 0) {
            const invite_section = document.createElement('div');
            invite_section.className = 'window-section';
            const invite_title = document.createElement('div');
            invite_title.className = 'window-section-title';
            invite_title.textContent = 'Add Members';
            const invite_box = document.createElement('div');
            invite_box.className = 'window-section-body';
            invite_box.style.maxHeight = '140px';
            invite_box.style.overflowY = 'auto';

            for (const cand of candidates) {
                const row = document.createElement('label');
                row.className = 'window-hstack';
                row.style.cursor = 'pointer';

                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.onchange = () => {
                    if (cb.checked) {
                        to_invite.add(cand.id);
                    } else {
                        to_invite.delete(cand.id);
                    }
                };

                const name = document.createElement('span');
                name.className = 'window-text';
                name.textContent = cand.name;

                row.append(cb, name);
                invite_box.appendChild(row);
            }

            invite_section.append(invite_title, invite_box);
            body.appendChild(invite_section);
        }

        const actions: LocalWindowAction[] = [
            {
                label: 'Close',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
        ];

        if (self_id && member_set.has(self_id)) {
            actions.unshift({
                label: 'Leave Room',
                style: 'destructive',
                closeWindow: true,
                on_click: () => on_remove(self_id),
            });
        }

        if (candidates.length > 0) {
            actions.push({
                label: 'Invite Selected',
                style: 'suggested',
                closeWindow: false,
                on_click: () => {
                    if (to_invite.size === 0) return;
                    on_invite([...to_invite]);
                    hide_overlay();
                },
            });
        }

        present_local({
            title: 'Private Room Members',
            width: 440,
            body,
            actions,
        });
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
        open_emoji_picker,
        open_reactions_overview,
        open_create_private_room,
        open_manage_private_room,
    };
}