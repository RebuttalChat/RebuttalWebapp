import { UserUUID } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_text_message from '../../templates/client-text-message.html';
import client_template_text_segment from '../../templates/client-text-segment.html';
import client_template_seen_avatar from '../../templates/client-seen-avatar.html';
import client_template_seen_more from '../../templates/client-seen-more.html';
import client_template_reply_chip from '../../templates/client-reply-chip.html';
import client_template_react_pill from '../../templates/client-react-pill.html';
import client_template_fullscreen_image from '../../templates/client-fullscreen-image.html';
import client_template_attachment_image from '../../templates/client-attachment-image.html';
import client_template_fullscreen_video from '../../templates/client-fullscreen-video.html';
import client_template_attachment_file from '../../templates/client-attachment-file.html';

import { FullscreenType, RebuttalClientInternal } from "../types";
import { resolve_asset_url, summarize_top_reacts } from '../client_helpers';
import { create_inline_audio_player, format_media_duration } from '../audio_player';
import { bind_message_context_menu } from '../context_menus';

export function populate_room(this: RebuttalClientInternal) {
    if (!this.current_view) {
        // TODO A server page, or client view for this connection to server
        // this.el.core_view.replaceChildren();
        return;
    }
    const is_electron = this.get_app().is_running_in_electron();
    const room = this.get_current_view();
    const voiceroom = this.get_current_voice_room();
    if (!room) {
        // Error, maybe the server hasn't updated us correctly that a room was added
        this.el.core_view.replaceChildren();
        return;
    }
    if (voiceroom) {
        const lobby = this.el.voice_view.querySelector('.voice-lobby');
        if (lobby) {
            lobby.remove();
        }
        let peer_elements: HTMLElement[] = [];
        for (const child_element of this.el.voice_view.children) {
            if (child_element instanceof HTMLElement && typeof child_element.dataset.peerid === 'string') {
                peer_elements.push(child_element);
            }
        }
        const sorted_peers = [...voiceroom.peers].sort((a, b) => a.localeCompare(b));
        for (const peer_id of sorted_peers) {
            this.populate_room_video(peer_id);
            peer_elements = peer_elements.filter((x) => x.dataset.peerid !== peer_id);
        }

        for (const delete_element of peer_elements) {
            this.el.voice_view.removeChild(delete_element);
        }
    } else {
        this.el.voice_view.replaceChildren();
    }

    if (room.type === 'voice') {
        this.el.voice_view.style.display = '';
        this.el.text_view.style.display = 'none';
        this.el.text_input_form.style.display = 'none';

        if (!voiceroom || voiceroom.id !== room.id) {
            this.populate_voice_lobby(room);
        }
    }
    if (room.type === 'text') {
        this.el.voice_view.style.display = 'none';
        this.el.text_view.style.display = '';
        this.el.text_input_form.style.display = '';
        const current_room_state = this.rooms.get(this.current_view);
        const curent_view_messages = current_room_state?.segments;
        if (curent_view_messages !== undefined) {
            const max_seen_avatars = 5;
            const me = this.get_user_uuid();
            const room_seen = current_room_state?.seen_by_user;
            const users_by_seen_idx = new Map<number, UserUUID[]>();
            if (room_seen) {
                for (const [uid, seen_idx] of room_seen.entries()) {
                    if (uid === me) continue;
                    const list = users_by_seen_idx.get(seen_idx) ?? [];
                    list.push(uid);
                    users_by_seen_idx.set(seen_idx, list);
                }
            }

            const theme = this.get_app().get_settings().get_theme();
            const hide_dup_name = this.get_app().get_settings().get_hide_duplicate_name();
            let previous_user_uuid: UserUUID | null = null;
            const sorted_segment_keys = [...curent_view_messages.keys()].sort((a, b) => a - b);
            for (const segment_key of sorted_segment_keys) {
                const segment_div = this.get_or_reconstitute(
                    `${this.connection_id}-text-segment-${this.current_view}-${segment_key}`,
                    client_template_text_segment,
                    { segment: `${this.current_view}-${segment_key}` },
                );

                const segment = curent_view_messages.get(segment_key);
                if (segment !== undefined) {
                    for (const message of segment) {
                        const msg_idx = message.ref.idx;
                        const message_div = this.get_or_reconstitute(
                            `${this.connection_id}-text-message-${this.current_view}-${msg_idx}`,
                            client_template_text_message,
                            { messageid: `${this.current_view}-${msg_idx}` },
                        );

                        const seen_users = users_by_seen_idx.get(msg_idx) ?? [];
                        const replies = message.reply ?? [];
                        const reply_sig = replies.map((ref) => {
                            const cm = this.find_cached_message(ref);
                            const ru = cm?.user_id ? this.get_user_by_uuid(cm.user_id) : null;
                            return [ref.room_id, ref.idx, cm?.text ?? '', cm?.user_name ?? '', cm?.img ?? '', ru?.name ?? '', ru?.avatar ?? ''];
                        });
                        const user = message.user_id ? this.get_user_by_uuid(message.user_id) : null;
                        const display_name = message.user_id
                            ? (user ? user.name : '[deleted user]')
                            : (message.user_name || 'System');
                        const raw_avatar = message.user_id
                            ? (user?.avatar ?? null)
                            : (message.img ?? null);
                        const avatar_url = raw_avatar
                            ? resolve_asset_url(this.hostname, this.get_app().is_running_in_electron(), raw_avatar)
                            : null;

                        const hide_sender = Boolean(hide_dup_name && message.user_id && previous_user_uuid === message.user_id);

                        const render_sig = JSON.stringify({
                            theme,
                            me,
                            type: message.type,
                            user_id: message.user_id ?? null,
                            display_name,
                            avatar_url,
                            hide_sender,
                            tags: message.tags ?? [],
                            text: 'text' in message ? message.text : '',
                            url: message.url,
                            attachment: message.attachment ?? [],
                            reacts: message.reacts ?? {},
                            seen_users,
                            reply_sig,
                        });

                        if (message_div.dataset.renderSig === render_sig) {
                            segment_div.append(message_div);
                            previous_user_uuid = message.user_id ?? null;
                            continue;
                        }
                        message_div.dataset.renderSig = render_sig;
                        message_div.classList.toggle('message-even', msg_idx % 2 === 0);
                        const message_user_text = <HTMLElement>message_div.getElementsByClassName('messageusertext')[0];
                        const message_user_image = <HTMLImageElement>message_div.getElementsByClassName('messageavatar')[0];
                        const message_message = <HTMLSpanElement>message_div.getElementsByClassName('messagemessage')[0];
                        const message_url = <HTMLLinkElement>message_div.getElementsByClassName('messageurl')[0];
                        const message_attachments = <HTMLDivElement>message_div.getElementsByClassName('messageattachments')[0];
                        message_div.dataset.roomId = message.ref.room_id;
                        message_div.dataset.msgIdx = String(message.ref.idx);

                        const message_replies = <HTMLDivElement>message_div.getElementsByClassName('messagereplies')[0];
                        const message_reacts = <HTMLDivElement>message_div.getElementsByClassName('messagereacts')[0];
                        const message_seen = <HTMLDivElement>message_div.getElementsByClassName('messageseen')[0];
                        const react_btn = <HTMLButtonElement>message_div.getElementsByClassName('message-react-btn')[0];

                        if (message_seen) {
                            message_seen.replaceChildren();
                            const seen_users = users_by_seen_idx.get(message.ref.idx) ?? [];
                            if (seen_users.length > 0) {
                                message_seen.style.display = 'flex';
                                const visible_users = seen_users.slice(0, max_seen_avatars);
                                const overflow = seen_users.length - visible_users.length;
                                const theme = this.get_app().get_settings().get_theme();
                                const seen_names: string[] = [];

                                for (const uid of visible_users) {
                                    const u = this.get_user_by_uuid(uid);
                                    const uname = u ? u.name : '[deleted user]';
                                    seen_names.push(uname);
                                    const img = this.reconstitute(client_template_seen_avatar, {
                                        src: u?.avatar
                                            ? resolve_asset_url(this.hostname, is_electron, u.avatar)
                                            : `img/${theme}/avatar.svg`,
                                        title: `Seen by ${uname}`,
                                    });
                                    message_seen.appendChild(img);
                                }

                                if (overflow > 0) {
                                    const extra_names = seen_users
                                        .slice(max_seen_avatars)
                                        .map((uid) => this.get_user_by_uuid(uid)?.name ?? '[deleted user]');
                                    const tag = this.reconstitute(client_template_seen_more, {
                                        count: String(overflow),
                                        title: `Seen by ${[...seen_names, ...extra_names].join(', ')}`,
                                    });
                                    message_seen.appendChild(tag);
                                }
                            } else {
                                message_seen.style.display = 'none';
                            }
                        }
                        const reply_btn = <HTMLButtonElement>message_div.getElementsByClassName('message-reply-btn')[0];

                        segment_div.append(message_div);

                        if (react_btn) {
                            react_btn.onclick = (e: MouseEvent) => {
                                e.stopPropagation();
                                const my_id = this.get_user_uuid();
                                const my_react = my_id ? message.reacts?.[my_id] : undefined;
                                this.window_mgr?.open_emoji_picker(my_react, (emoji) => {
                                    this.send.message_react(message.ref, emoji);
                                });
                            };
                        }
                        if (reply_btn) {
                            reply_btn.onclick = (e: MouseEvent) => {
                                e.stopPropagation();
                                this.add_reply_reference({
                                    room_id: message.ref.room_id,
                                    idx: message.ref.idx,
                                });
                            };
                        }
                        if (message_replies) {
                            message_replies.replaceChildren();
                            const replies = message.reply ?? [];
                            if (replies.length > 0) {
                                message_replies.style.display = 'flex';
                                const theme = this.get_app().get_settings().get_theme();
                                for (const ref of replies) {
                                    const ref_room = this.get_room(ref.room_id);
                                    const cached_msg = this.find_cached_message(ref);
                                    let avatar_src = '';
                                    let chip_label = `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;

                                    if (cached_msg) {
                                        const ref_user = cached_msg.user_id
                                            ? this.get_user_by_uuid(cached_msg.user_id)
                                            : null;
                                        const author_name = cached_msg.type === 'webhook'
                                            ? (cached_msg.user_name || 'Webhook')
                                            : (ref_user ? ref_user.name : '[deleted user]');
                                        avatar_src = cached_msg.type === 'webhook'
                                            ? (cached_msg.img ? resolve_asset_url(this.hostname, is_electron, cached_msg.img) : `img/${theme}/avatar.svg`)
                                            : (ref_user?.avatar ? resolve_asset_url(this.hostname, is_electron, ref_user.avatar) : `img/${theme}/avatar.svg`);

                                        const snippet = cached_msg.text.length > 48
                                            ? cached_msg.text.slice(0, 48).trimEnd() + '…'
                                            : (cached_msg.text || '[attachment]');

                                        const prefix = ref.room_id !== message.ref.room_id
                                            ? `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} `
                                            : '↪ ';

                                        chip_label = `${prefix}${author_name}: ${snippet}`;
                                    }

                                    const chip = this.reconstitute(client_template_reply_chip, {
                                        avatar: avatar_src,
                                        label: chip_label,
                                    });
                                    if (!avatar_src) {
                                        chip.querySelector('.reply-ref-avatar')?.remove();
                                    }
                                    chip.onclick = (e: MouseEvent) => {
                                        e.stopPropagation();
                                        this.jump_to_message(ref);
                                    };
                                    message_replies.appendChild(chip);
                                }

                            } else {
                                message_replies.style.display = 'none';
                            }
                        }

                        if (message_reacts) {
                            message_reacts.replaceChildren();
                            const top_reacts = summarize_top_reacts(message.reacts ?? {}, 5);
                            if (top_reacts.length > 0) {
                                message_reacts.style.display = 'flex';
                                const my_id = this.get_user_uuid();
                                for (const item of top_reacts) {
                                    const pill = this.reconstitute(client_template_react_pill, {
                                        emoji: item.emoji,
                                        count: String(item.count),
                                    });
                                    if (my_id && item.users.includes(my_id)) {
                                        pill.classList.add('react-pill-mine');
                                    }
                                    message_reacts.appendChild(pill);
                                }

                                message_reacts.onclick = () => {
                                    this.window_mgr?.open_reactions_overview(message.reacts ?? {});
                                };
                            } else {
                                message_reacts.style.display = 'none';
                                message_reacts.onclick = null;
                            }
                        }

                        const first_url = message.url.length > 0 ? message.url[0] : null;

                        const render_attachments = () => {
                            if (!message_attachments) return;
                            const existing_players = new Map<string, HTMLElement>();
                            for (const el of message_attachments.querySelectorAll<HTMLElement>('.message-attachment-audio[data-audio-url]')) {
                                if (el.dataset.audioUrl) {
                                    existing_players.set(el.dataset.audioUrl, el);
                                }
                            }
                            message_attachments.replaceChildren();
                            if (!message.attachment || message.attachment.length === 0) {
                                message_attachments.style.display = 'none';
                                return;
                            }
                            message_attachments.style.display = 'flex';

                            for (const att of message.attachment) {
                                const full_url = resolve_asset_url(this.hostname, is_electron, att.path);
                                const thumb_url = att.thumbnail
                                    ? resolve_asset_url(this.hostname, is_electron, att.thumbnail)
                                    : '';
                                const mime = att.mime_type;
                                const label = att.file_name || 'Attachment';

                                if (mime.startsWith('image/')) {
                                    const img = <HTMLImageElement>this.reconstitute(
                                        client_template_attachment_image,
                                        { src: thumb_url || full_url, label },
                                    );
                                    img.onclick = (e: MouseEvent) => {
                                        e.stopPropagation();
                                        const fs_img = <HTMLImageElement>this.reconstitute(
                                            client_template_fullscreen_image,
                                            { src: full_url, label },
                                        );
                                        this.get_app().set_fullscreen_element(fs_img, {
                                            type: FullscreenType.IMAGE,
                                        });
                                    };
                                    message_attachments.appendChild(img);
                                } else if (mime.startsWith('video/')) {
                                    const card = document.createElement('div');
                                    card.className = 'message-attachment-video';
                                    card.title = `Play ${label}`;

                                    if (thumb_url) {
                                        const img = document.createElement('img');
                                        img.className = 'message-attachment-video-thumb';
                                        img.src = thumb_url;
                                        img.alt = label;
                                        card.appendChild(img);
                                    } else {
                                        const placeholder = document.createElement('div');
                                        placeholder.className = 'message-attachment-video-placeholder';
                                        const name_span = document.createElement('span');
                                        name_span.className = 'message-attachment-filename';
                                        name_span.textContent = label;
                                        placeholder.appendChild(name_span);
                                        card.appendChild(placeholder);
                                    }

                                    const badge = document.createElement('span');
                                    badge.className = 'message-attachment-play-badge';
                                    const dur = format_media_duration(att.duration);
                                    badge.textContent = dur ? `▶ ${dur}` : '▶';
                                    card.appendChild(badge);

                                    card.onclick = (e: MouseEvent) => {
                                        e.stopPropagation();
                                        const fs_video = <HTMLVideoElement>this.reconstitute(
                                            client_template_fullscreen_video,
                                            { src: full_url },
                                        );
                                        fs_video.onclick = (ev) => ev.stopPropagation();
                                        this.get_app().set_fullscreen_element(fs_video, {
                                            type: FullscreenType.IMAGE,
                                            closed_callback: () => {
                                                fs_video.pause();
                                                fs_video.removeAttribute('src');
                                                fs_video.load();
                                            },
                                        });
                                    };

                                    message_attachments.appendChild(card);
                                } else if (mime.startsWith('audio/')) {
                                    let player = existing_players.get(full_url);
                                    if (!player) {
                                        player = create_inline_audio_player(full_url, att.duration);
                                        player.dataset.audioUrl = full_url;
                                    }
                                    message_attachments.appendChild(player);
                                } else {
                                    const link = <HTMLAnchorElement>this.reconstitute(
                                        client_template_attachment_file,
                                        { url: full_url, label },
                                    );
                                    link.onclick = (e: MouseEvent) => e.stopPropagation();
                                    message_attachments.appendChild(link);
                                }

                            }
                        };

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
                            message_message.innerHTML = this.get_app().get_parser().parse(message.text).innerHTML;
                            bind_message_context_menu(this, message_div, message);
                        }
                        if (first_url) {
                            message_url.setAttribute('href', first_url);
                            message_url.textContent = first_url;
                            message_url.style.display = '';
                        } else {
                            message_url.style.display = 'none';
                        }
                        render_attachments();
                        message_user_text.style.opacity = hide_sender ? '0.0' : '';
                        message_user_image.style.opacity = hide_sender ? '0.0' : '';
                        previous_user_uuid = message.user_id ?? null;
                    }
                }

                this.el.text_chat_scroller.appendChild(segment_div);
            }
            requestAnimationFrame(() => {
                this.flush_seen_for_current_view();
            });
            if (this.el.text_chat_scroller.clientHeight >= this.el.text_chat_scroller.scrollHeight) {
                const earliest_seg_num = this.get_earliest_text_segment(this.current_view);
                if (earliest_seg_num === undefined || earliest_seg_num > 0) {
                    this.load_more_text();
                }
            }
            const scroller = this.el.text_chat_scroller;
            // Only auto-scroll if the user is actively following the bottom of the room.
            if (this.following_bottom) {
                scroller.scrollTo({
                    top: scroller.scrollHeight,
                    behavior: 'smooth',
                });
            }
        }
        this.render_upload_queue();
    }
};