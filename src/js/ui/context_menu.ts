import type {
    PeerUUID,
    UserUUID,
    v1_shared_context_type,
    v1_shared_message_real,
    v1_shared_room,
    v1_shared_room_type,
    v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import { v4 as uuidv4 } from 'uuid';
import app_context_menu_item from '../../templates/app_context_menu_item.html';
import type { AppEngine } from '../app/types';
import { ServerState, type ClientEngine } from '../client/types';
import { hydrate_template } from './dom';
import { open_confirm_modal } from './modals/confirm_modal';
import { open_edit_message_modal } from './modals/message_modals';
import {
    open_manage_private_room_modal,
    open_rename_room_modal,
} from './modals/room_modals';
import { open_set_user_group_modal } from './modals/user_modals';
import type { WindowManager } from './window_manager';
import { open_fullscreen_media } from './fullscreen';

export interface ContextMenuActionItem {
    text: string;
    class?: string;
    callback: () => void;
}

export interface ContextMenuSliderItem {
    text: string;
    class?: string;
    slider: number;
    callback: (ev: Event) => void;
}

export type ContextMenuItem = ContextMenuActionItem | ContextMenuSliderItem;

export function close_context_menu(): void {
    const menu = document.getElementById('contextmenu');
    const outer = document.getElementById('contextmenuouter');
    if (menu) {
        menu.style.display = 'none';
        menu.onmouseleave = null;
    }
    if (outer) {
        outer.style.display = 'none';
    }
}

export function show_context_menu(list: ContextMenuItem[], e: MouseEvent): void {
    if (list.length === 0) {
        return;
    }
    const menu = document.getElementById('contextmenu');
    const outer = document.getElementById('contextmenuouter');
    if (!menu || !outer) {
        return;
    }

    menu.replaceChildren();
    let x = 0;
    let y = 0;
    if (e.pageX || e.pageY) {
        x = e.pageX;
        y = e.pageY;
    } else if (e.clientX || e.clientY) {
        x = e.clientX + (document.documentElement.scrollLeft || document.body.scrollLeft);
        y = e.clientY + (document.documentElement.scrollTop || document.body.scrollTop);
    } else {
        return;
    }

    menu.style.display = 'none';
    if (x < window.innerWidth / 2) {
        menu.style.left = `${x + 2}px`;
        menu.style.right = '';
    } else {
        menu.style.right = `${window.innerWidth - (x - 2)}px`;
        menu.style.left = '';
    }
    if (y < window.innerHeight / 2) {
        menu.style.top = `${y + 2}px`;
        menu.style.bottom = '';
    } else {
        menu.style.bottom = `${window.innerHeight - (y - 2)}px`;
        menu.style.top = '';
    }

    for (const item of list) {
        const uuid = uuidv4();
        const slider_val = 'slider' in item ? String(item.slider) : '';
        const { root: itemdiv } = hydrate_template(app_context_menu_item, {
            text: item.text,
            uuid,
            slidervalue: slider_val,
        });
        const slider = itemdiv.getElementsByClassName('slider')[0] as HTMLInputElement | undefined;
        const slider_label = itemdiv.getElementsByClassName('slider-label')[0] as HTMLLabelElement | undefined;
        const text_el = itemdiv.getElementsByClassName('con-text')[0] as HTMLDivElement | undefined;

        if ('slider' in item) {
            if (slider) {
                slider.id = 'volumeslider';
                slider.type = 'range';
                slider.min = '0.0';
                slider.max = '1.0';
                slider.step = '0.01';
                slider.value = String(item.slider);
                slider.oninput = item.callback;
                slider.style.display = '';
            }
            if (slider_label) slider_label.style.display = '';
            if (text_el) text_el.style.display = 'none';
        } else {
            if (text_el) {
                text_el.innerText = item.text;
                text_el.style.display = '';
            }
            itemdiv.onclick = () => {
                close_context_menu();
                item.callback();
            };
            if (item.class && item.class.trim().length > 0) {
                itemdiv.classList.add(item.class);
            }
            if (slider) slider.style.display = 'none';
            if (slider_label) slider_label.style.display = 'none';
        }
        menu.appendChild(itemdiv);
    }

    menu.style.display = 'block';
    outer.style.display = 'block';
    outer.onclick = (ev: MouseEvent) => {
        if (ev.target === outer) {
            close_context_menu();
        }
    };
    menu.onmouseleave = () => {
        close_context_menu();
    };
}
interface ContextMenuOption {
    label: string;
    permission_required: string;
    option: string;
}

function collect_plugin_items(
    client: ClientEngine,
    type: v1_shared_context_type | 'live_stream',
    id: string,
): ContextMenuItem[] {
    const list: ContextMenuItem[] = [];
    if (type === 'live_stream') {
        return list;
    }
    const menus = client.get_context_menus() as Partial<
        Record<v1_shared_context_type, ContextMenuOption[]>
    >;
    const items = menus[type] ?? [];
    for (const option of items) {
        if (option.permission_required !== '' && !client.has_permission(option.permission_required)) {
            continue;
        }
        list.push({
            text: option.label,
            class: '',
            callback: () => {
                client.send.context_option(type, option.option, id);
            },
        });
    }
    return list;
}


function get_room_display_name(client: ClientEngine, room: v1_shared_room): string {
    if (room.owner !== undefined && (!room.name || room.name.trim().length === 0)) {
        const me = client.get_self_user_id();
        const other_names = room.members
            .filter((uid) => uid !== me)
            .map((uid) => client.get_user_by_id(uid)?.name ?? uid.slice(0, 8));
        if (other_names.length > 0) {
            return other_names.join(', ');
        }
    }
    return room.name;
}

function open_or_create_dm(
    client: ClientEngine,
    target_user_id: UserUUID,
    room_type: v1_shared_room_type,
): void {
    const my_id = client.get_self_user_id();
    const existing = client.get_rooms().find((r) => {
        if (r.owner === undefined || r.type !== room_type) {
            return false;
        }
        if (r.name && r.name.trim().length > 0) {
            return false;
        }
        const expected = my_id && my_id !== target_user_id ? [my_id, target_user_id] : [target_user_id];
        return r.members.length === expected.length && expected.every((id) => r.members.includes(id));
    });
    if (existing) {
        if (room_type === 'voice') {
            void client.dispatch({ type: 'CLIENT_JOIN_VOICE', room_id: existing.id });
        } else {
            void client.dispatch({ type: 'CLIENT_SELECT_ROOM', room_id: existing.id });
        }
        return;
    }
    const req_id = client.send.create_private_room(room_type, [target_user_id]);
    const unsub = client.on('client:private_room_receipt', (ev) => {
        if (ev.req_id === req_id) {
            unsub();
            if (ev.room_id) {
                if (room_type === 'voice') {
                    void client.dispatch({ type: 'CLIENT_JOIN_VOICE', room_id: ev.room_id });
                } else {
                    void client.dispatch({ type: 'CLIENT_SELECT_ROOM', room_id: ev.room_id });
                }
            }
        }
    });
}

export function show_server_icon_context_menu(
    app: AppEngine,
    client: ClientEngine,
    e: MouseEvent,
): void {
    e.preventDefault();
    e.stopPropagation();
    const state = client.get_state();
    const is_connected = state === ServerState.CONNECTED || state === ServerState.CONNECTED_NOT_AUTHED;
    const items: ContextMenuItem[] = [];

    if (is_connected) {
        items.push({
            text: 'Disconnect',
            class: '',
            callback: () => {
                void client.dispatch({ type: 'CLIENT_DISCONNECT' });
            },
        });
    } else {
        items.push({
            text: 'Connect',
            class: '',
            callback: () => {
                void client.dispatch({ type: 'CLIENT_CONNECT' });
            },
        });
    }

    items.push({
        text: 'Remove Profile',
        class: 'contextremoveroom',
        callback: () => {
            void app.dispatch({ type: 'APP_REMOVE_CLIENT', profile_id: client.profile_id });
        },
    });

    show_context_menu(items, e);
}

export function show_user_context_menu(
    client: ClientEngine,
    wm: WindowManager,
    e: MouseEvent,
    user: v1_shared_user,
): void {
    e.preventDefault();
    const list = collect_plugin_items(client, 'user', user.id);

    if (!client.user_is_me(user.id) && client.has_permission('privateRoom')) {
        list.push({
            text: 'Direct Message',
            class: '',
            callback: () => {
                open_or_create_dm(client, user.id, 'text');
            },
        });
        list.push({
            text: 'Private Voice Call',
            class: '',
            callback: () => {
                open_or_create_dm(client, user.id, 'voice');
            },
        });
    }

    if (client.has_permission('setUserGroup')) {
        list.push({
            text: 'Set User Group',
            class: '',
            callback: () => {
                open_set_user_group_modal(
                    wm,
                    client.profile_id,
                    user.name,
                    Object.keys(client.get_server_groups()),
                    (group_name) => {
                        client.send.set_user_group(user.id, group_name);
                    },
                );
            },
        });
    }

    const active_voice = client.get_current_voice_room();
    if (active_voice && active_voice.type === 'stage' && user.peers) {
        const target_peer = user.peers.find((pid) => active_voice.peers.includes(pid));
        if (target_peer) {
            const is_focused = active_voice.focused.includes(target_peer);
            if (is_focused && (client.user_is_me(user.id) || client.has_permission('manageStage'))) {
                list.push({
                    text: 'Deplatform',
                    class: '',
                    callback: () => {
                        client.send.stage_speaker(target_peer, false);
                    },
                });
            } else if (!is_focused && client.has_permission('manageStage')) {
                list.push({
                    text: 'Platform',
                    class: '',
                    callback: () => {
                        client.send.stage_speaker(target_peer, true);
                    },
                });
            }
        }
    }
    if (client.has_permission('serverMute')) {
        list.push({
            text: user.suppress ? 'Server Unmute' : 'Server Mute',
            class: '',
            callback: () => {
                client.send.server_mute(user.id, !user.suppress);
            },
        });
    }
    if (client.has_permission('removeUser')) {
        list.push({
            text: 'Delete User',
            class: 'contextremoveuser',
            callback: () => {
                open_confirm_modal(
                    wm,
                    client.profile_id,
                    'Delete User',
                    `Are you sure you want to delete user "${user.name}" ? This cannot be undone.`,
                    'Delete User',
                    (with_vengeance) => {
                        client.send.remove_user(user.id, with_vengeance);
                    },
                    'Also delete all messages & uploads from this user',
                );
            },
        });
    }
    show_context_menu(list, e);
}
export function show_room_context_menu(
    client: ClientEngine,
    wm: WindowManager,
    e: MouseEvent,
    room: v1_shared_room,
): void {
    e.preventDefault();
    const is_private = room.owner !== undefined;
    const is_voice_like = room.type === 'voice' || room.type === 'stage';
    const ctx: v1_shared_context_type = is_private
        ? is_voice_like
            ? 'private_voice_room'
            : 'private_text_room'
        : room.type === 'stage'
            ? 'stage_room'
            : room.type === 'announcement'
                ? 'announcement_room'
                : is_voice_like
                    ? 'voice_room'
                    : 'text_room';
    const list = collect_plugin_items(client, ctx, room.id);
    if (is_voice_like) {
        const current_voice = client.get_current_voice_room();
        if (current_voice?.id === room.id) {
            list.push({
                text: 'Leave chat',
                class: '',
                callback: () => {
                    void client.dispatch({ type: 'CLIENT_LEAVE_VOICE' });
                },
            });
        } else {
            list.push({
                text: 'Join chat',
                class: '',
                callback: () => {
                    void client.dispatch({ type: 'CLIENT_JOIN_VOICE', room_id: room.id });
                },
            });
        }
    }
    const my_id = client.get_self_user_id() ?? undefined;
    const is_owner = Boolean(is_private && my_id && room.owner === my_id);
    if (is_private) {
        list.push({
            text: 'Manage Members',
            class: '',
            callback: () => {
                open_manage_private_room_modal(
                    wm,
                    room,
                    client.get_users(),
                    my_id,
                    (user_ids) => client.send.invite_private_room(room.id, user_ids),
                    (user_id) => client.send.leave_private_room(room.id, user_id),
                );
            },
        });
        if (my_id && room.members.includes(my_id)) {
            list.push({
                text: 'Leave Private Room',
                class: 'contextremoveroom',
                callback: () => {
                    client.send.leave_private_room(room.id, my_id);
                },
            });
        }
    }
    if (is_owner || client.has_permission('renameRoom')) {
        list.push({
            text: 'Rename Room',
            class: '',
            callback: () => {
                open_rename_room_modal(
                    wm,
                    client.profile_id,
                    get_room_display_name(client, room),
                    (new_name) => {
                        client.send.update_room(room.id, new_name, room.position);
                    },
                );
            },
        });
    }
    if (is_owner || client.has_permission('removeRoom')) {
        list.push({
            text: 'Delete Room',
            class: 'contextremoveroom',
            callback: () => {
                open_confirm_modal(
                    wm,
                    client.profile_id,
                    'Delete Room',
                    `Are you sure you want to delete "${get_room_display_name(client, room)}" ? This cannot be undone.`,
                    'Delete Room',
                    () => {
                        client.send.remove_room(room.id);
                    },
                );
            },
        });
    }
    show_context_menu(list, e);
}
export function show_message_context_menu(
    client: ClientEngine,
    wm: WindowManager,
    e: MouseEvent,
    message: v1_shared_message_real,
): void {
    e.preventDefault();
    if (message.text === 'Message Removed') {
        return;
    }
    const msg_idx = message.ref.idx;
    const value_id = `${message.ref.room_id}: ${msg_idx}`;
    const list = collect_plugin_items(client, 'message', value_id);
    if (message.user_id === client.get_self_user_id() || client.has_permission('changeMessage')) {
        list.push({
            text: 'Edit Message',
            class: 'contexteditmessage',
            callback: () => {
                open_edit_message_modal(wm, client.profile_id, message.text, (new_text) => {
                    client.send.update_message({
                        ref: message.ref,
                        text: new_text,
                        url: message.url,
                        tags: message.tags,
                    });
                });
            },
        });
    }
    if (message.user_id === client.get_self_user_id() || client.has_permission('removeMessage')) {
        list.push({
            text: 'Delete Message',
            class: 'contextremovemessage',
            callback: () => {
                client.send.remove_message(message.ref.room_id, msg_idx);
            },
        });
    }
    show_context_menu(list, e);
}
export function show_livestream_context_menu(
    client: ClientEngine,
    e: MouseEvent,
    user: v1_shared_user,
    watching: boolean,
    peer_id: PeerUUID,
    video_el?: HTMLVideoElement,
): void {
    e.preventDefault();
    const list: ContextMenuItem[] = [];

    if (watching) {
        if (!client.user_is_me(user.id)) {
            list.push({
                text: 'Stop watching',
                class: 'contextstopstream',
                callback: () => {
                    void client.voice.dispatch({
                        type: 'VOICE_SET_WATCHING',
                        peer_id,
                        watching: false,
                    });
                },
            });
        }
        if (video_el) {
            list.push({
                text: 'Fullscreen',
                class: 'contextfullscreen',
                callback: () => {
                    const fs_video = document.createElement('video');
                    fs_video.srcObject = video_el.srcObject;
                    fs_video.autoplay = true;
                    fs_video.playsInline = true;
                    fs_video.muted = video_el.muted;
                    void fs_video.play().catch(() => { });
                    open_fullscreen_media(fs_video, () => {
                        fs_video.pause();
                        fs_video.srcObject = null;
                    });
                },
            });
        }
    } else {
        list.push({
            text: 'Watch',
            class: 'contextstartstream',
            callback: () => {
                void client.voice.dispatch({
                    type: 'VOICE_SET_WATCHING',
                    peer_id,
                    watching: true,
                });
            },
        });
    }

    show_context_menu(list, e);
}
