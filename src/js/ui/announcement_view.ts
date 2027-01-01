import type {
    RoomUUID,
    UserUUID,
    v1_shared_message_real,
    v1_shared_message_reference,
    v1_shared_room,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_announcement from '../../templates/client-announcement.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import { hydrate_template, type HydratedTemplate } from './dom';
import { create_message_renderer } from './message_view';
import { resolve_asset_url } from '../client/client_engine';

export interface AnnouncementViewDeps {
    app: AppEngine;
    client: ClientEngine;
    is_electron: boolean;
    announcement_container: HTMLElement;
    stage_input_pane: HTMLElement;
    input_form: HTMLFormElement;
    text_input: HTMLTextAreaElement;
    parse_message_html: (raw: string) => string;
    has_active_reply: () => boolean;
    on_reply_clicked?: (ref: v1_shared_message_reference) => void;
    on_react_clicked?: (message: v1_shared_message_real) => void;
    on_reactions_overview?: (reacts: Record<UserUUID, string>) => void;
    on_jump_to_message?: (ref: v1_shared_message_reference) => void;
    on_message_context_menu?: (e: MouseEvent, message: v1_shared_message_real) => void;
}

type AnnouncementRefKey =
    | 'time'
    | 'avatar'
    | 'author'
    | 'replies'
    | 'body'
    | 'url'
    | 'attachments'
    | 'react-btn'
    | 'reply-btn'
    | 'reacts'
    | 'seen';

export interface AnnouncementView {
    sync_composer_visibility(): void;
    jump_to_message(ref: v1_shared_message_reference): void;
    dispose(): void;
}

function group_announcements(
    room: v1_shared_room,
    all_messages: v1_shared_message_real[],
): {
    top_level: v1_shared_message_real[];
    replies_by_parent: Map<number, v1_shared_message_real[]>;
} {
    const by_idx = new Map<number, v1_shared_message_real>();
    for (const msg of all_messages) {
        by_idx.set(msg.ref.idx, msg);
    }

    const top_level: v1_shared_message_real[] = [];
    const replies_by_parent = new Map<number, v1_shared_message_real[]>();

    for (const msg of all_messages) {
        const same_room_replies = (msg.reply ?? []).filter((r) => r.room_id === room.id);
        if (same_room_replies.length === 0) {
            top_level.push(msg);
        } else {
            const parent_ref = same_room_replies[0];
            if (by_idx.has(parent_ref.idx)) {
                const list = replies_by_parent.get(parent_ref.idx) ?? [];
                list.push(msg);
                replies_by_parent.set(parent_ref.idx, list);
            }
        }
    }

    return { top_level, replies_by_parent };
}

export function mount_announcement_view(deps: AnnouncementViewDeps): AnnouncementView {
    const post_nodes = new Map<string, HydratedTemplate<AnnouncementRefKey>>();
    let active_room_id: RoomUUID | null = null;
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


    const handle_reply_clicked = (ref: v1_shared_message_reference): void => {
        deps.on_reply_clicked?.(ref);
        sync_composer_visibility();
        deps.text_input.focus();
    };

    const messages_ui = create_message_renderer({
        ...deps,
        on_reply_clicked: handle_reply_clicked,
    });

    const render_announcement_post = (
        room: v1_shared_room,
        message: v1_shared_message_real,
        users_by_seen_idx: Map<number, UserUUID[]>,
    ): HTMLElement => {
        const theme = deps.app.get_settings().theme;
        const me = deps.client.get_self_user_id();
        const msg_idx = message.ref.idx;
        const key = `${room.id}:${msg_idx}`;

        let hydrated = post_nodes.get(key);
        if (!hydrated) {
            hydrated = hydrate_template<AnnouncementRefKey>(client_template_announcement, {
                client: deps.client.profile_id,
                messageid: `${room.id}-${msg_idx}`,
            });
            post_nodes.set(key, hydrated);
        }
        const { root: el, refs } = hydrated;

        el.classList.add('announcement-post');

        const seen_users = users_by_seen_idx.get(msg_idx) ?? [];
        const user = message.user_id ? deps.client.get_user_by_id(message.user_id) : null;
        const display_name = message.user_id
            ? user
                ? user.name
                : '[deleted user]'
            : message.user_name || 'System';
        const resolved_avatar = message.user_id
            ? deps.client.get_user_avatar(message.user_id)
            : {
                src: message.img
                    ? resolve_asset_url(deps.client.hostname, deps.is_electron, message.img)
                    : `img/${theme}/avatar.svg`,
                is_fallback: !message.img,
            };
        const avatar_url = resolved_avatar.src;

        const sig = JSON.stringify({
            theme,
            me,
            type: message.type,
            user_id: message.user_id ?? null,
            display_name,
            avatar_url,
            tags: message.tags ?? [],
            text: message.text,
            url: message.url,
            attachment: message.attachment ?? [],
            reacts: message.reacts ?? {},
            seen_users,
            reply: message.reply ?? [],
        });

        if (el.dataset.renderSig === sig) {
            return el;
        }
        el.dataset.renderSig = sig;
        el.classList.toggle('tagged', Boolean(message.tags && me && message.tags.includes(me)));
        el.dataset.roomId = room.id;
        el.dataset.msgIdx = String(msg_idx);

        const avatar_el = refs.avatar as HTMLImageElement;
        const url_el = refs.url as HTMLAnchorElement;
        const react_btn = refs['react-btn'] as HTMLButtonElement | undefined;
        const reply_btn = refs['reply-btn'] as HTMLButtonElement | undefined;

        messages_ui.render_seen(refs.seen, seen_users);
        messages_ui.render_replies(refs.replies, message, theme, false);
        messages_ui.render_reacts(refs.reacts, message);
        messages_ui.render_attachments(refs.attachments, message);

        if (react_btn) {
            react_btn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                deps.on_react_clicked?.(message);
            };
        }
        if (reply_btn) {
            reply_btn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                handle_reply_clicked(message.ref);
            };
        }

        avatar_el.src = resolved_avatar.src;
        if (message.user_id) {
            avatar_el.dataset.avatarUserId = message.user_id;
        } else {
            delete avatar_el.dataset.avatarUserId;
        }
        if (resolved_avatar.is_fallback) {
            avatar_el.dataset.src = 'avatar.svg';
        } else {
            delete avatar_el.dataset.src;
        }

        refs.author.textContent = display_name;
        refs.body.innerHTML = deps.parse_message_html(message.text);
        el.oncontextmenu = (e: MouseEvent) => {
            deps.on_message_context_menu?.(e, message);
        };

        const first_url = message.url.length > 0 ? message.url[0] : null;
        if (first_url) {
            url_el.href = first_url;
            url_el.textContent = first_url;
            url_el.style.display = '';
        } else {
            url_el.style.display = 'none';
        }

        return el;
    };

    const sync_composer_visibility = (): void => {
        const room = deps.client.get_current_view();
        if (!room || room.type !== 'announcement') {
            return;
        }
        const can_post = deps.client.has_permission('postAnnouncement');
        const is_replying = deps.has_active_reply();
        if (can_post || is_replying) {
            deps.stage_input_pane.style.display = '';
            deps.input_form.style.display = '';
            deps.text_input.disabled = false;
            deps.text_input.placeholder = is_replying
                ? 'Reply to announcement...'
                : 'Publish an announcement...';
        } else {
            deps.stage_input_pane.style.display = 'none';
        }
    };

    const render = (): void => {
        const room = deps.client.get_current_view();
        if (!room || room.type !== 'announcement') {
            active_room_id = null;
            loading_older_for_seg = null;
            return;
        }
        const is_room_switch = active_room_id !== room.id;
        if (is_room_switch) {
            loading_older_for_seg = null;
        }
        active_room_id = room.id;
        sync_composer_visibility();
        const msg_state = deps.client.get_room_messages(room.id);
        if (!msg_state) {
            deps.announcement_container.replaceChildren();
            return;
        }
        const prev_scroll_height = deps.announcement_container.scrollHeight;
        const prev_scroll_top = deps.announcement_container.scrollTop;

        const all_messages: v1_shared_message_real[] = [];
        const sorted_keys = [...msg_state.segments.keys()].sort((a, b) => a - b);
        const earliest_seg = sorted_keys.length > 0 ? sorted_keys[0] : null;
        if (earliest_seg !== null && loading_older_for_seg !== null && earliest_seg < loading_older_for_seg) {
            loading_older_for_seg = null;
        }
        for (const seg_key of sorted_keys) {
            const seg = msg_state.segments.get(seg_key);
            if (seg) {
                all_messages.push(...seg);
            }
        }
        all_messages.sort((a, b) => a.ref.idx - b.ref.idx);
        const { top_level, replies_by_parent } = group_announcements(room, all_messages);
        const users_by_seen_idx = messages_ui.build_seen_index(room.id);
        const feed = document.createElement('div');
        feed.className = 'announcement-feed';
        for (const announcement of top_level) {
            const thread = document.createElement('div');
            thread.className = 'announcement-thread';
            thread.appendChild(render_announcement_post(room, announcement, users_by_seen_idx));
            const child_replies = replies_by_parent.get(announcement.ref.idx) ?? [];
            if (child_replies.length > 0) {
                const replies_box = document.createElement('div');
                replies_box.className = 'announcement-replies';
                for (const rep of child_replies) {
                    replies_box.appendChild(
                        messages_ui.render_message(room, rep, users_by_seen_idx, {
                            is_nested_reply: true,
                            hide_reply_chips: true,
                        }),
                    );
                }
                thread.appendChild(replies_box);
            }
            feed.appendChild(thread);
        }
        deps.announcement_container.replaceChildren(feed);
        if (!is_room_switch && prev_scroll_top > 0 && deps.announcement_container.scrollHeight > prev_scroll_height) {
            deps.announcement_container.scrollTop =
                prev_scroll_top + (deps.announcement_container.scrollHeight - prev_scroll_height);
        }

        if (pending_jump_ref && pending_jump_ref.room_id === room.id) {
            const target = deps.announcement_container.querySelector<HTMLElement>(
                `[data-room-id="${pending_jump_ref.room_id}"][data-msg-idx="${pending_jump_ref.idx}"]`,
            );
            if (target) {
                pending_jump_ref = null;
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

        if (all_messages.length > 0) {
            const highest_idx = all_messages[all_messages.length - 1].ref.idx;
            requestAnimationFrame(() => {
                void deps.client.dispatch({
                    type: 'CLIENT_MARK_SEEN',
                    ref: { room_id: room.id, idx: highest_idx },
                });
            });
        }
        if (
            earliest_seg !== null &&
            earliest_seg > 0 &&
            (deps.announcement_container.scrollHeight <= deps.announcement_container.clientHeight ||
                deps.announcement_container.scrollTop < 60) &&
            loading_older_for_seg !== earliest_seg
        ) {
            loading_older_for_seg = earliest_seg;
            void deps.client.dispatch({
                type: 'CLIENT_LOAD_OLDER_MESSAGES',
                room_id: room.id,
            });
        }
    };

    deps.announcement_container.onscroll = () => {
        if (!active_room_id || deps.announcement_container.scrollTop >= 60) {
            return;
        }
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
    };
    const unsubs = [
        deps.client.on('client:view_changed', () => render()),
        deps.client.on('client:messages_updated', ({ room_id }) => {
            if (room_id === active_room_id) {
                render();
            }
        }),
        deps.client.on('client:seen_updated', ({ ref }) => {
            if (ref.room_id === active_room_id) {
                render();
            }
        }),
        deps.client.on('client:users_updated', () => {
            if (active_room_id) {
                render();
            }
        }),
        deps.client.on('client:user_avatar_changed', ({ user_id, src, is_fallback }) => {
            for (const hydrated of post_nodes.values()) {
                const imgs = hydrated.root.querySelectorAll<HTMLImageElement>(
                    `img[data-avatar-user-id="${user_id}"]`,
                );
                for (const img of imgs) {
                    img.src = src;
                    if (is_fallback) {
                        img.dataset.src = 'avatar.svg';
                    } else {
                        delete img.dataset.src;
                    }
                }
            }
        }),
        deps.client.on('client:permissions_changed', () => {
            if (active_room_id) {
                sync_composer_visibility();
            }
        }),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (active_room_id && changed_keys.includes('theme')) {
                render();
            }
        }),
    ];
    const jump_to_message = (ref: v1_shared_message_reference): void => {
        pending_jump_ref = ref;
        if (active_room_id !== ref.room_id) {
            void deps.client.dispatch({
                type: 'CLIENT_SELECT_ROOM',
                room_id: ref.room_id,
                follow_bottom: false,
            });
            return;
        }
        render();
    };

    render();
    return {
        sync_composer_visibility,
        jump_to_message,
        dispose: () => {
            for (const unsub of unsubs) {
                unsub();
            }
            post_nodes.clear();
            messages_ui.clear();
        },
    };

}