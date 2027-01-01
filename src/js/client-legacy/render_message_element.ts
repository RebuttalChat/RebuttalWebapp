import { UserUUID, v1_shared_message_real, v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_text_message from '../../templates/client-text-message.html';
import client_template_announcement from '../../templates/client-announcement.html';
import client_template_seen_avatar from '../../templates/client-seen-avatar.html';
import client_template_seen_more from '../../templates/client-seen-more.html';
import client_template_reply_chip from '../../templates/client-reply-chip.html';
import client_template_react_pill from '../../templates/client-react-pill.html';

import { RebuttalClientInternal } from '../types';
import { resolve_asset_url, summarize_top_reacts } from '../client_helpers';
import { bind_message_context_menu } from '../context_menus';
import { render_message_attachments } from './render_message_attachments';

function render_seen_avatars(
    client: RebuttalClientInternal,
    container: HTMLDivElement | undefined,
    seen_users: UserUUID[],
): void {
    if (!container) {
        return;
    }
    container.replaceChildren();
    if (seen_users.length === 0) {
        container.style.display = 'none';
        return;
    }

    const is_electron = client.get_app().is_running_in_electron();
    const theme = client.get_app().get_settings().get_theme();
    const max_seen_avatars = 5;
    const visible_users = seen_users.slice(0, max_seen_avatars);
    const overflow = seen_users.length - visible_users.length;
    const seen_names: string[] = [];

    container.style.display = 'flex';
    for (const uid of visible_users) {
        const u = client.get_user_by_uuid(uid);
        const uname = u ? u.name : '[deleted user]';
        seen_names.push(uname);
        const img = client.reconstitute(client_template_seen_avatar, {
            src: u?.avatar
                ? resolve_asset_url(client.hostname, is_electron, u.avatar)
                : `img/${theme}/avatar.svg`,
            title: `Seen by ${uname}`,
        });
        container.appendChild(img);
    }

    if (overflow > 0) {
        const extra_names = seen_users
            .slice(max_seen_avatars)
            .map((uid) => client.get_user_by_uuid(uid)?.name ?? '[deleted user]');
        const tag = client.reconstitute(client_template_seen_more, {
            count: String(overflow),
            title: `Seen by ${[...seen_names, ...extra_names].join(', ')}`,
        });
        container.appendChild(tag);
    }
}

function render_reply_chips(
    client: RebuttalClientInternal,
    container: HTMLDivElement | undefined,
    message: v1_shared_message_real,
    hide_chips: boolean,
): void {
    if (!container) {
        return;
    }
    container.replaceChildren();
    const replies = message.reply ?? [];
    if (replies.length === 0 || hide_chips) {
        container.style.display = 'none';
        return;
    }

    const is_electron = client.get_app().is_running_in_electron();
    const theme = client.get_app().get_settings().get_theme();
    container.style.display = 'flex';

    for (const ref of replies) {
        const ref_room = client.get_room(ref.room_id);
        const cached_msg = client.find_cached_message(ref);
        let avatar_src = '';
        let chip_label = `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;

        if (cached_msg) {
            const ref_user = cached_msg.user_id
                ? client.get_user_by_uuid(cached_msg.user_id)
                : null;
            const author_name = cached_msg.type === 'webhook'
                ? (cached_msg.user_name || 'Webhook')
                : (ref_user ? ref_user.name : '[deleted user]');
            avatar_src = cached_msg.type === 'webhook'
                ? (cached_msg.img ? resolve_asset_url(client.hostname, is_electron, cached_msg.img) : `img/${theme}/avatar.svg`)
                : (ref_user?.avatar ? resolve_asset_url(client.hostname, is_electron, ref_user.avatar) : `img/${theme}/avatar.svg`);

            const snippet = cached_msg.text.length > 48
                ? cached_msg.text.slice(0, 48).trimEnd() + '…'
                : (cached_msg.text || '[attachment]');
            const prefix = ref.room_id !== message.ref.room_id
                ? `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} `
                : '↪ ';
            chip_label = `${prefix}${author_name}: ${snippet}`;
        }

        const chip = client.reconstitute(client_template_reply_chip, {
            avatar: avatar_src,
            label: chip_label,
        });
        if (!avatar_src) {
            chip.querySelector('.reply-ref-avatar')?.remove();
        }
        chip.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            client.jump_to_message(ref);
        };
        container.appendChild(chip);
    }
}

function render_reaction_pills(
    client: RebuttalClientInternal,
    container: HTMLDivElement | undefined,
    message: v1_shared_message_real,
): void {
    if (!container) {
        return;
    }
    container.replaceChildren();
    const top_reacts = summarize_top_reacts(message.reacts ?? {}, 5);
    if (top_reacts.length === 0) {
        container.style.display = 'none';
        container.onclick = null;
        return;
    }

    container.style.display = 'flex';
    const my_id = client.get_user_uuid();
    for (const item of top_reacts) {
        const pill = client.reconstitute(client_template_react_pill, {
            emoji: item.emoji,
            count: String(item.count),
        });
        if (my_id && item.users.includes(my_id)) {
            pill.classList.add('react-pill-mine');
        }
        container.appendChild(pill);
    }
    container.onclick = () => {
        client.window_mgr?.open_reactions_overview(message.reacts ?? {});
    };
}

export function render_message_element(
    client: RebuttalClientInternal,
    room: v1_shared_room,
    message: v1_shared_message_real,
    users_by_seen_idx: Map<number, UserUUID[]>,
    hide_sender: boolean,
    is_nested_reply = false,
): HTMLElement {
    const is_electron = client.get_app().is_running_in_electron();
    const me = client.get_user_uuid();
    const theme = client.get_app().get_settings().get_theme();
    const msg_idx = message.ref.idx;

    const is_announcement_post = room.type === 'announcement' && !is_nested_reply;
    const message_div = client.get_or_reconstitute(
        is_announcement_post
            ? `${client.connection_id}-announcement-${room.id}-${msg_idx}`
            : `${client.connection_id}-text-message-${room.id}-${msg_idx}`,
        is_announcement_post ? client_template_announcement : client_template_text_message,
        { messageid: `${room.id}-${msg_idx}` },
    );
    message_div.classList.toggle('announcement-nested-reply', is_nested_reply);

    const seen_users = users_by_seen_idx.get(msg_idx) ?? [];
    const replies = message.reply ?? [];
    const reply_sig = replies.map((ref) => {
        const cm = client.find_cached_message(ref);
        const ru = cm?.user_id ? client.get_user_by_uuid(cm.user_id) : null;
        return [ref.room_id, ref.idx, cm?.text ?? '', cm?.user_name ?? '', cm?.img ?? '', ru?.name ?? '', ru?.avatar ?? ''];
    });
    const user = message.user_id ? client.get_user_by_uuid(message.user_id) : null;
    const display_name = message.user_id
        ? (user ? user.name : '[deleted user]')
        : (message.user_name || 'System');
    const raw_avatar = message.user_id ? (user?.avatar ?? null) : (message.img ?? null);
    const avatar_url = raw_avatar ? resolve_asset_url(client.hostname, is_electron, raw_avatar) : null;

    const render_sig = JSON.stringify({
        theme,
        me,
        type: message.type,
        user_id: message.user_id ?? null,
        display_name,
        avatar_url,
        hide_sender,
        is_nested_reply,
        tags: message.tags ?? [],
        text: 'text' in message ? message.text : '',
        url: message.url,
        attachment: message.attachment ?? [],
        reacts: message.reacts ?? {},
        seen_users,
        reply_sig,
    });

    if (message_div.dataset.renderSig === render_sig) {
        return message_div;
    }
    message_div.dataset.renderSig = render_sig;
    message_div.classList.toggle('message-even', msg_idx % 2 === 0);
    message_div.dataset.roomId = message.ref.room_id;
    message_div.dataset.msgIdx = String(message.ref.idx);

    const message_user_text = <HTMLElement>message_div.getElementsByClassName('messageusertext')[0];
    const message_user_image = <HTMLImageElement>message_div.getElementsByClassName('messageavatar')[0];
    const message_message = <HTMLSpanElement>message_div.getElementsByClassName('messagemessage')[0];
    const message_url = <HTMLLinkElement>message_div.getElementsByClassName('messageurl')[0];
    const message_attachments = <HTMLDivElement>message_div.getElementsByClassName('messageattachments')[0];
    const message_replies = <HTMLDivElement>message_div.getElementsByClassName('messagereplies')[0];
    const message_reacts = <HTMLDivElement>message_div.getElementsByClassName('messagereacts')[0];
    const message_seen = <HTMLDivElement>message_div.getElementsByClassName('messageseen')[0];
    const react_btn = <HTMLButtonElement>message_div.getElementsByClassName('message-react-btn')[0];
    const reply_btn = <HTMLButtonElement>message_div.getElementsByClassName('message-reply-btn')[0];

    render_seen_avatars(client, message_seen, seen_users);
    render_reply_chips(client, message_replies, message, is_nested_reply);
    render_reaction_pills(client, message_reacts, message);
    render_message_attachments(client, message_attachments, message);

    if (react_btn) {
        react_btn.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            const my_id = client.get_user_uuid();
            const my_react = my_id ? message.reacts?.[my_id] : undefined;
            client.window_mgr?.open_emoji_picker(my_react, (emoji) => {
                client.send.message_react(message.ref, emoji);
            });
        };
    }

    if (reply_btn) {
        reply_btn.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            client.add_reply_reference({
                room_id: message.ref.room_id,
                idx: message.ref.idx,
            });
            if (room.type === 'announcement') {
                client.populate_room();
                client.el.text_input.focus();
            }
        };
    }
    message_div.classList.toggle('tagged', Boolean(message.tags && me && message.tags.includes(me)));
    if (avatar_url) {
        message_user_image.src = avatar_url;
        delete message_user_image.dataset.src;
    } else {
        message_user_image.src = 'img/' + theme + '/avatar.svg';
        message_user_image.dataset.src = 'avatar.svg';
    }
    message_user_text.textContent = display_name + ':';
    if ('text' in message) {
        message_message.innerHTML = client.get_app().get_parser().parse(message.text).innerHTML;
        bind_message_context_menu(client, message_div, message);
    }
    const first_url = message.url.length > 0 ? message.url[0] : null;
    if (first_url) {
        message_url.setAttribute('href', first_url);
        message_url.textContent = first_url;
        message_url.style.display = '';
    } else {
        message_url.style.display = 'none';
    }
    message_user_text.style.opacity = hide_sender ? '0.0' : '';
    message_user_image.style.opacity = hide_sender ? '0.0' : '';
    return message_div;
}