import type {
    RoomUUID,
    UserUUID,
    v1_shared_message_real,
    v1_shared_message_reference,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_text_segment from '../../templates/client-text-segment.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import { hydrate_template } from './dom';
import { create_message_renderer } from './message_view';

export interface TextViewDeps {
    app: AppEngine;
    client: ClientEngine;
    is_electron: boolean;
    scroller: HTMLElement;
    load_more_banner: HTMLElement;
    scroll_bottom_btn: HTMLButtonElement;
    parse_message_html: (raw: string) => string;
    on_reply_clicked?: (ref: v1_shared_message_reference) => void;
    on_react_clicked?: (message: v1_shared_message_real) => void;
    on_reactions_overview?: (reacts: Record<UserUUID, string>) => void;
    on_jump_to_message?: (ref: v1_shared_message_reference) => void;
    on_message_context_menu?: (e: MouseEvent, message: v1_shared_message_real) => void;
}

export interface TextView {
    follow_bottom(): void;
    jump_to_message(ref: v1_shared_message_reference): void;
    dispose(): void;
}

export function mount_text_view(deps: TextViewDeps): TextView {
    const segment_nodes = new Map<string, HTMLElement>();
    const messages_ui = create_message_renderer(deps);
    let active_room_id: RoomUUID | null = null;
    let following_bottom = true;
    let skip_scroll_calc = false;
    let loading_older_for_seg: number | null = null;
    let pending_jump_ref: v1_shared_message_reference | null = null;

    const highlight_element = (el: HTMLElement): void => {
        requestAnimationFrame(() => {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        el.classList.remove('message-jump-highlight');
        void el.offsetWidth;
        el.classList.add('message-jump-highlight');
        const clear_highlight = () => {
            el.classList.remove('message-jump-highlight');
            el.removeEventListener('animationend', clear_highlight);
        };
        el.addEventListener('animationend', clear_highlight, { once: true });
    };


    const flush_seen = (room_id: RoomUUID): void => {
        const room_state = deps.client.get_room_messages(room_id);
        if (!room_state || room_state.segments.size === 0) {
            return;
        }
        let highest_idx = -1;
        for (const list of room_state.segments.values()) {
            for (const m of list) {
                if (m.ref.idx > highest_idx) {
                    highest_idx = m.ref.idx;
                }
            }
        }
        if (highest_idx >= 0 && following_bottom) {
            void deps.client.dispatch({
                type: 'CLIENT_MARK_SEEN',
                ref: { room_id, idx: highest_idx },
            });
        }
    };

    const render_current_room = (smooth_scroll = true): void => {
        const room = deps.client.get_current_view();
        if (!room || (room.type !== 'text' && room.type !== 'stage')) {
            return;
        }

        const is_room_switch = active_room_id !== room.id;
        if (is_room_switch) {
            active_room_id = room.id;
            loading_older_for_seg = null;
            deps.scroller.replaceChildren(deps.load_more_banner);
        }

        const msg_state = deps.client.get_room_messages(room.id);
        if (!msg_state) {
            return;
        }

        const prev_scroll_height = deps.scroller.scrollHeight;
        const prev_scroll_top = deps.scroller.scrollTop;

        const users_by_seen_idx = messages_ui.build_seen_index(room.id);
        const hide_dup = deps.app.get_settings().hide_duplicate_name;
        const sorted_keys = [...msg_state.segments.keys()].sort((a, b) => a - b);
        const earliest_seg = sorted_keys.length > 0 ? sorted_keys[0] : null;

        if (earliest_seg !== null && loading_older_for_seg !== null && earliest_seg < loading_older_for_seg) {
            loading_older_for_seg = null;
        }

        deps.load_more_banner.style.display =
            earliest_seg === null || earliest_seg === 0 ? 'none' : '';

        let prev_user: UserUUID | null = null;
        for (const seg_key of sorted_keys) {
            const seg_id = `${room.id}:${seg_key}`;
            let seg_el = segment_nodes.get(seg_id);
            if (!seg_el) {
                const hydrated = hydrate_template(client_template_text_segment, {
                    client: deps.client.profile_id,
                    segment: `${room.id}-${seg_key}`,
                });
                seg_el = hydrated.root;
                segment_nodes.set(seg_id, seg_el);
            }

            const messages = msg_state.segments.get(seg_key) ?? [];
            for (const msg of messages) {
                const hide_sender = Boolean(hide_dup && msg.user_id && prev_user === msg.user_id);
                const msg_el = messages_ui.render_message(room, msg, users_by_seen_idx, {
                    hide_sender,
                });
                seg_el.appendChild(msg_el);
                prev_user = msg.user_id ?? null;
            }
            deps.scroller.appendChild(seg_el);
        }

        requestAnimationFrame(() => flush_seen(room.id));

        if (following_bottom) {
            skip_scroll_calc = true;
            deps.scroller.scrollTo({
                top: deps.scroller.scrollHeight,
                behavior: smooth_scroll ? 'smooth' : 'auto',
            });
            deps.scroll_bottom_btn.style.display = 'none';
        } else if (!is_room_switch && deps.scroller.scrollHeight > prev_scroll_height) {
            skip_scroll_calc = true;
            deps.scroller.scrollTop = prev_scroll_top + (deps.scroller.scrollHeight - prev_scroll_height);
        }

        if (pending_jump_ref && pending_jump_ref.room_id === room.id) {
            const target = deps.scroller.querySelector<HTMLElement>(
                `.message[data-room-id="${pending_jump_ref.room_id}"][data-msg-idx="${pending_jump_ref.idx}"]`,
            );
            if (target) {
                pending_jump_ref = null;
                following_bottom = false;
                deps.scroll_bottom_btn.style.display = '';
                highlight_element(target);
                return;
            }
            if (earliest_seg !== null && earliest_seg > 0) {
                if (loading_older_for_seg !== earliest_seg) {
                    loading_older_for_seg = earliest_seg;
                    void deps.client.dispatch({
                        type: 'CLIENT_LOAD_OLDER_MESSAGES',
                        room_id: room.id,
                    });
                }
                return;
            }
            pending_jump_ref = null;
        }

        if (
            earliest_seg !== null &&
            earliest_seg > 0 &&
            (deps.scroller.clientHeight >= deps.scroller.scrollHeight ||
                (!following_bottom && deps.scroller.scrollTop < 60)) &&
            loading_older_for_seg !== earliest_seg
        ) {
            loading_older_for_seg = earliest_seg;
            void deps.client.dispatch({
                type: 'CLIENT_LOAD_OLDER_MESSAGES',
                room_id: room.id,
            });
        }
    };

    deps.scroller.onscroll = () => {
        if (skip_scroll_calc) {
            skip_scroll_calc = false;
            return;
        }
        const distance_from_bottom =
            deps.scroller.scrollHeight - deps.scroller.scrollTop - deps.scroller.clientHeight;
        following_bottom = distance_from_bottom < 48;
        deps.scroll_bottom_btn.style.display = following_bottom ? 'none' : '';

        if (following_bottom && active_room_id) {
            flush_seen(active_room_id);
        }
        if (deps.scroller.scrollTop < 60 && active_room_id) {
            const msg_state = deps.client.get_room_messages(active_room_id);
            const sorted = msg_state ? [...msg_state.segments.keys()].sort((a, b) => a - b) : [];
            const earliest = sorted.length > 0 ? sorted[0] : null;
            if (earliest !== null && earliest > 0 && loading_older_for_seg !== earliest) {
                loading_older_for_seg = earliest;
                void deps.client.dispatch({
                    type: 'CLIENT_LOAD_OLDER_MESSAGES',
                    room_id: active_room_id,
                });
            }
        }
    };
    const handle_media_resized = (e: Event): void => {
        const target = e.target;
        if (!(target instanceof HTMLImageElement || target instanceof HTMLVideoElement)) {
            return;
        }
        if (following_bottom) {
            skip_scroll_calc = true;
            deps.scroller.scrollTop = deps.scroller.scrollHeight;
        }
    };
    deps.scroller.addEventListener('load', handle_media_resized, true);
    deps.scroller.addEventListener('loadeddata', handle_media_resized, true);

    deps.scroll_bottom_btn.onclick = () => {
        following_bottom = true;
        deps.scroll_bottom_btn.style.display = 'none';
        deps.scroller.scrollTo({
            top: deps.scroller.scrollHeight,
            behavior: 'smooth',
        });
        if (active_room_id) {
            flush_seen(active_room_id);
        }
    };

    const unsubs = [

        deps.client.on('client:view_changed', ({ follow_bottom }) => {
            following_bottom = follow_bottom;
            render_current_room(false);
        }),
        deps.client.on('client:messages_updated', ({ room_id }) => {
            if (room_id === active_room_id) {
                render_current_room(true);
            }
        }),
        deps.client.on('client:seen_updated', ({ ref }) => {
            if (ref.room_id === active_room_id) {
                render_current_room(false);
            }
        }),
        deps.client.on('client:users_updated', () => {
            if (active_room_id) {
                render_current_room(false);
            }
        }),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (
                active_room_id &&
                (changed_keys.includes('theme') || changed_keys.includes('hide_duplicate_name'))
            ) {
                render_current_room(false);
            }
        }),
    ];

    render_current_room(false);

    const jump_to_message = (ref: v1_shared_message_reference): void => {
        following_bottom = false;
        pending_jump_ref = ref;
        if (active_room_id !== ref.room_id) {
            void deps.client.dispatch({
                type: 'CLIENT_SELECT_ROOM',
                room_id: ref.room_id,
                follow_bottom: false,
            });
            return;
        }
        render_current_room(false);
    };

    return {
        follow_bottom: () => {
            following_bottom = true;
        },
        jump_to_message,
        dispose: () => {
            deps.scroller.removeEventListener('load', handle_media_resized, true);
            deps.scroller.removeEventListener('loadeddata', handle_media_resized, true);
            for (const unsub of unsubs) {
                unsub();
            }
            segment_nodes.clear();
            messages_ui.clear();
        },

    };
}
