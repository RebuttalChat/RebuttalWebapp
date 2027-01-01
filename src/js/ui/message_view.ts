import type {
    RoomUUID,
    UserUUID,
    v1_shared_message_real,
    v1_shared_message_reference,
    v1_shared_reacts,
    v1_shared_room,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_react_pill from '../../templates/client-react-pill.html';
import client_template_reply_chip from '../../templates/client-reply-chip.html';
import client_template_seen_avatar from '../../templates/client-seen-avatar.html';
import client_template_seen_more from '../../templates/client-seen-more.html';
import client_template_text_message from '../../templates/client-text-message.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import { render_message_attachments } from './attachments';
import { hydrate_template, type HydratedTemplate } from './dom';

type MessageRefKey =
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

export interface MessageRendererDeps {
    app: AppEngine;
    client: ClientEngine;
    is_electron: boolean;
    parse_message_html: (raw: string) => string;
    on_reply_clicked?: (ref: v1_shared_message_reference) => void;
    on_react_clicked?: (message: v1_shared_message_real) => void;
    on_reactions_overview?: (reacts: Record<UserUUID, string>) => void;
    on_jump_to_message?: (ref: v1_shared_message_reference) => void;
    on_message_context_menu?: (e: MouseEvent, message: v1_shared_message_real) => void;
}

export interface RenderMessageOptions {
    hide_sender?: boolean;
    is_nested_reply?: boolean;
    hide_reply_chips?: boolean;
}

export interface MessageRenderer {
    build_seen_index(room_id: RoomUUID): Map<number, UserUUID[]>;
    render_seen(container: HTMLElement, seen_users: UserUUID[]): void;
    render_replies(
        container: HTMLElement,
        message: v1_shared_message_real,
        theme: string,
        is_nested_reply?: boolean,
    ): void;
    render_reacts(container: HTMLElement, message: v1_shared_message_real): void;
    render_attachments(container: HTMLElement, message: v1_shared_message_real): void;
    render_message(
        room: v1_shared_room,
        message: v1_shared_message_real,
        users_by_seen_idx: Map<number, UserUUID[]>,
        options?: RenderMessageOptions,
    ): HTMLElement;
    clear(): void;
}

export function resolve_asset_url(hostname: URL, is_electron: boolean, asset_path: string): string {
    if (!asset_path) return '';
    if (/^(https?:|data:|blob:)/i.test(asset_path)) return asset_path;
    const normalized = asset_path.startsWith('/') ? asset_path : `/${asset_path}`;
    if (is_electron && hostname) {
        return `https://${hostname.host}${normalized}`;
    }
    return normalized;
}

export function summarize_top_reacts(
    reacts: v1_shared_reacts,
    limit = 5,
): { emoji: string; count: number; users: UserUUID[] }[] {
    const grouped = new Map<string, UserUUID[]>();
    for (const [user_id, emoji] of Object.entries(reacts)) {
        if (!emoji) continue;
        const users = grouped.get(emoji) ?? [];
        users.push(user_id);
        grouped.set(emoji, users);
    }
    return [...grouped.entries()]
        .map(([emoji, users]) => ({ emoji, count: users.length, users }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
}


export function create_message_renderer(deps: MessageRendererDeps): MessageRenderer {
    const message_nodes = new Map<string, HydratedTemplate<MessageRefKey>>();

    const build_seen_index = (room_id: RoomUUID): Map<number, UserUUID[]> => {
        const me = deps.client.get_self_user_id();
        const room_seen = deps.client.get_room_messages(room_id)?.seen_by_user;
        const by_idx = new Map<number, UserUUID[]>();
        if (room_seen) {
            for (const [uid, seen_idx] of room_seen.entries()) {
                if (uid === me) {
                    continue;
                }
                const list = by_idx.get(seen_idx) ?? [];
                list.push(uid);
                by_idx.set(seen_idx, list);
            }
        }
        return by_idx;
    };

    const render_seen = (container: HTMLElement, seen_users: UserUUID[]): void => {
        container.replaceChildren();
        if (seen_users.length === 0) {
            container.style.display = 'none';
            return;
        }
        const max_avatars = 5;
        const visible = seen_users.slice(0, max_avatars);
        const overflow = seen_users.length - visible.length;
        const names: string[] = [];

        container.style.display = 'flex';
        for (const uid of visible) {
            const u = deps.client.get_user_by_id(uid);
            const uname = u ? u.name : '[deleted user]';
            names.push(uname);
            const av = deps.client.get_user_avatar(uid);
            const { root } = hydrate_template(client_template_seen_avatar, {
                src: av.src,
                title: `Seen by ${uname}`,
            });
            const img = root instanceof HTMLImageElement ? root : root.querySelector('img');
            if (img) {
                img.dataset.avatarUserId = uid;
                if (av.is_fallback) {
                    img.dataset.src = 'avatar.svg';
                } else {
                    delete img.dataset.src;
                }
            }
            container.appendChild(root);
        }


        if (overflow > 0) {
            const extra = seen_users
                .slice(max_avatars)
                .map((uid) => deps.client.get_user_by_id(uid)?.name ?? '[deleted user]');
            const { root } = hydrate_template(client_template_seen_more, {
                count: String(overflow),
                title: `Seen by ${[...names, ...extra].join(', ')}`,
            });
            container.appendChild(root);
        }
    };

    const render_replies = (
        container: HTMLElement,
        message: v1_shared_message_real,
        theme: string,
        is_nested_reply = false,
    ): void => {
        container.replaceChildren();
        const replies = is_nested_reply ? (message.reply ?? []).slice(1) : (message.reply ?? []);
        if (replies.length === 0) {
            container.style.display = 'none';
            return;
        }

        container.style.display = 'flex';
        for (const ref of replies) {
            const ref_room = deps.client.get_room(ref.room_id);
            const cached = deps.client.find_cached_message(ref);
            let avatar_src = '';
            let label = `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;

            let avatar_user_id: UserUUID | null = null;
            let avatar_is_fallback = false;
            if (cached) {
                const ref_user = cached.user_id ? deps.client.get_user_by_id(cached.user_id) : null;
                const author =
                    cached.type === 'webhook'
                        ? cached.user_name || 'Webhook'
                        : ref_user
                            ? ref_user.name
                            : '[deleted user]';
                if (cached.type === 'webhook') {
                    avatar_src = cached.img
                        ? resolve_asset_url(deps.client.hostname, deps.is_electron, cached.img)
                        : `img/${theme}/avatar.svg`;
                    avatar_is_fallback = !cached.img;
                } else {
                    avatar_user_id = cached.user_id ?? null;
                    const av = deps.client.get_user_avatar(avatar_user_id);
                    avatar_src = av.src;
                    avatar_is_fallback = av.is_fallback;
                }

                const snippet =
                    cached.text.length > 48
                        ? `${cached.text.slice(0, 48).trimEnd()}…`
                        : cached.text || '[attachment]';
                const prefix =
                    ref.room_id !== message.ref.room_id
                        ? `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} `
                        : '↪ ';
                label = `${prefix}${author}: ${snippet}`;
            }

            const { root } = hydrate_template(client_template_reply_chip, {
                avatar: avatar_src,
                label,
            });
            const chip_img = root.querySelector<HTMLImageElement>('.reply-ref-avatar');
            if (!avatar_src) {
                chip_img?.remove();
            } else if (chip_img) {
                if (avatar_user_id) {
                    chip_img.dataset.avatarUserId = avatar_user_id;
                }
                if (avatar_is_fallback) {
                    chip_img.dataset.src = 'avatar.svg';
                } else {
                    delete chip_img.dataset.src;
                }
            }

            root.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                deps.on_jump_to_message?.(ref);
            };
            container.appendChild(root);
        }
    };

    const render_reacts = (container: HTMLElement, message: v1_shared_message_real): void => {
        container.replaceChildren();
        const top = summarize_top_reacts(message.reacts ?? {}, 5);
        if (top.length === 0) {
            container.style.display = 'none';
            container.onclick = null;
            return;
        }

        container.style.display = 'flex';
        const me = deps.client.get_self_user_id();
        for (const item of top) {
            const { root } = hydrate_template(client_template_react_pill, {
                emoji: item.emoji,
                count: String(item.count),
            });
            if (me && item.users.includes(me)) {
                root.classList.add('react-pill-mine');
            }
            container.appendChild(root);
        }
        container.onclick = () => {
            deps.on_reactions_overview?.(message.reacts ?? {});
        };
    };

    const render_attachments = (container: HTMLElement, message: v1_shared_message_real): void => {
        render_message_attachments(
            container,
            message.attachment,
            deps.client.hostname,
            deps.is_electron,
        );
    };

    const render_message = (
        room: v1_shared_room,
        message: v1_shared_message_real,
        users_by_seen_idx: Map<number, UserUUID[]>,
        options: RenderMessageOptions = {},
    ): HTMLElement => {
        const hide_sender = Boolean(options.hide_sender);
        const is_nested_reply = Boolean(options.is_nested_reply);
        const hide_reply_chips = Boolean(options.hide_reply_chips);
        const theme = deps.app.get_settings().theme;
        const me = deps.client.get_self_user_id();
        const msg_idx = message.ref.idx;
        const key = `${room.id}:${msg_idx}:${is_nested_reply ? 'reply' : 'msg'}`;
        let hydrated = message_nodes.get(key);
        if (!hydrated) {
            hydrated = hydrate_template<MessageRefKey>(client_template_text_message, {
                client: deps.client.profile_id,
                messageid: `${room.id}-${msg_idx}`,
            });
            message_nodes.set(key, hydrated);
        }
        const { root: msg_el, refs } = hydrated;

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
            hide_sender,
            is_nested_reply,
            tags: message.tags ?? [],
            text: message.text,
            url: message.url,
            attachment: message.attachment ?? [],
            reacts: message.reacts ?? {},
            seen_users,
            reply: message.reply ?? [],
        });

        if (msg_el.dataset.renderSig === sig) {
            return msg_el;
        }
        msg_el.dataset.renderSig = sig;
        msg_el.classList.toggle('announcement-nested-reply', is_nested_reply);
        msg_el.classList.toggle('message-even', !is_nested_reply && msg_idx % 2 === 0);
        msg_el.classList.toggle('tagged', Boolean(message.tags && me && message.tags.includes(me)));
        msg_el.dataset.roomId = room.id;
        msg_el.dataset.msgIdx = String(msg_idx);

        const avatar_el = refs.avatar as HTMLImageElement;
        const url_el = refs.url as HTMLAnchorElement;
        const react_btn = refs['react-btn'] as HTMLButtonElement | undefined;
        const reply_btn = refs['reply-btn'] as HTMLButtonElement | undefined;

        render_seen(refs.seen, seen_users);
        if (hide_reply_chips) {
            refs.replies.replaceChildren();
            refs.replies.style.display = 'none';
        } else {
            render_replies(refs.replies, message, theme, is_nested_reply);
        }
        render_reacts(refs.reacts, message);
        render_attachments(refs.attachments, message);

        if (react_btn) {
            react_btn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                deps.on_react_clicked?.(message);
            };
        }
        if (reply_btn) {
            reply_btn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                deps.on_reply_clicked?.(message.ref);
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


        refs.author.textContent = `${display_name}:`;
        refs.author.style.opacity = hide_sender ? '0.0' : '';
        avatar_el.style.opacity = hide_sender ? '0.0' : '';
        refs.body.innerHTML = deps.parse_message_html(message.text);
        msg_el.oncontextmenu = (e: MouseEvent) => {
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

        return msg_el;
    };
    const unsub_avatar = deps.client.on('client:user_avatar_changed', ({ user_id, src, is_fallback }) => {
        for (const hydrated of message_nodes.values()) {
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
    });

    return {
        build_seen_index,
        render_seen,
        render_replies,
        render_reacts,
        render_attachments,
        render_message,
        clear: () => {
            unsub_avatar();
            message_nodes.clear();
        },
    };
}
