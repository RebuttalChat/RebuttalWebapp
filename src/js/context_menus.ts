import {
    type v1_shared_context_type,
    type v1_shared_message_real,
    type v1_shared_room,
    type v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import {
    type ContextMenuItem,
    FullscreenType,
    type RebuttalClientInternal,
} from './types';


function collect_plugin_items(
    client: RebuttalClientInternal,
    type: v1_shared_context_type | "live_stream",
    id: string,
): ContextMenuItem[] {
    const list: ContextMenuItem[] = [];
    if (type === "live_stream") {
        return list;
    }
    const items = client.context_menus.get(type) ?? [];
    for (const option of items) {
        if (option.permission_required !== '' && !client.has_perm(option.permission_required)) {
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

function show_if_non_empty(
    client: RebuttalClientInternal,
    list: ContextMenuItem[],
    e: MouseEvent,
): void {
    if (list.length > 0) {
        client.get_app().show_context_menu(list, e);
    }
}
export function bind_livestream_context_menu(
    client: RebuttalClientInternal,
    target: HTMLElement,
    user: v1_shared_user,
    watching: boolean,
    livestream_video?: HTMLVideoElement,
): void {
    target.oncontextmenu = (e: MouseEvent) => {
        e.preventDefault();
        const list = collect_plugin_items(client, 'live_stream', user.id);

        if (watching) {
            if (!client.user_is_me(user.id)) {
                list.push({
                    text: 'Stop watching',
                    callback: () => {
                        client.set_watching(user.id, false);
                    },
                    class: 'contextstopstream',
                });
            }
            if (livestream_video) {
                list.push({
                    text: 'Fullscreen',
                    callback: () => {
                        client.get_app().set_fullscreen_element(livestream_video, {
                            userid: user.id,
                            type: FullscreenType.LIVESTREAM,
                        });
                    },
                    class: 'contextfullscreen',
                });
            }
        } else {
            list.push({
                text: 'Watch',
                callback: () => {
                    client.set_watching(user.id, true);
                },
                class: 'contextstartstream',
            });
        }

        show_if_non_empty(client, list, e);
    };
}


export function bind_user_context_menu(
    client: RebuttalClientInternal,
    target: HTMLElement,
    user: v1_shared_user,
): void {
    target.oncontextmenu = (e: MouseEvent) => {
        e.preventDefault();
        const list = collect_plugin_items(client, 'user', user.id);

        if (!client.user_is_me(user.id) && client.has_perm('createPrivateRoom')) {
            list.push({
                text: 'Direct Message',
                class: '',
                callback: () => {
                    client.open_or_create_dm(user.id, 'text');
                },
            });
            list.push({
                text: 'Private Voice Call',
                class: '',
                callback: () => {
                    client.open_or_create_dm(user.id, 'voice');
                },
            });
        }


        if (client.has_perm('setUserGroup')) {
            list.push({
                text: 'Set User Group',
                class: '',
                callback: () => {
                    client.window_mgr?.open_set_user_group(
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
                if (is_focused && (client.user_is_me(user.id) || client.has_perm('manageStage'))) {
                    list.push({
                        text: client.user_is_me(user.id) ? 'Deplatform' : 'Deplatform',
                        class: '',
                        callback: () => {
                            client.send.stage_speaker(target_peer, false);
                        },
                    });
                } else if (!is_focused && client.has_perm('manageStage')) {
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
        if (client.has_perm('serverMute')) {
            list.push({
                text: user.suppress ? 'Server Unmute' : 'Server Mute',
                class: '',
                callback: () => {
                    client.send.server_mute(user.id, !user.suppress);
                },
            });
        }
        if (client.has_perm('removeUser')) {
            list.push({
                text: 'Delete User',
                class: 'contextremoveuser',
                callback: () => {
                    client.window_mgr?.open_confirm(
                        'Delete User',
                        'Are you sure you want to delete user "' + user.name + '"? This cannot be undone.',
                        'Delete User',
                        (with_vengeance) => {
                            client.send.remove_user(user.id, with_vengeance);
                        },
                        'Also delete all messages & uploads from this user',
                    );
                },
            });
        }


        show_if_non_empty(client, list, e);
    };
}

function append_room_admin_items(
    client: RebuttalClientInternal,
    room: v1_shared_room,
    list: ContextMenuItem[],
): void {
    const is_private = room.owner !== undefined;
    const my_id = client.get_user_uuid() ?? undefined;
    const is_owner = Boolean(is_private && my_id && room.owner === my_id);

    if (is_private) {
        list.push({
            text: 'Manage Members',
            class: '',
            callback: () => {
                client.window_mgr?.open_manage_private_room(
                    room,
                    client.user_list,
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

    if (is_owner || client.has_perm('renameRoom')) {
        list.push({
            text: 'Rename Room',
            class: '',
            callback: () => {
                client.window_mgr?.open_rename_room(
                    client.get_room_display_name(room),
                    (new_name) => {
                        client.send.update_room(room.id, new_name, room.position);
                    },
                );
            },
        });
    }

    if (is_owner || client.has_perm('removeRoom')) {
        list.push({
            text: 'Delete Room',
            class: 'contextremoveroom',
            callback: () => {
                client.window_mgr?.open_confirm(
                    'Delete Room',
                    `Are you sure you want to delete "${client.get_room_display_name(room)}"? This cannot be undone.`,
                    'Delete Room',
                    () => {
                        client.send.remove_room(room.id);
                    },
                );
            },
        });
    }
}

export function bind_textroom_context_menu(
    client: RebuttalClientInternal,
    target: HTMLElement,
    room: v1_shared_room,
): void {
    target.oncontextmenu = (e: MouseEvent) => {
        e.preventDefault();
        const ctx = room.owner !== undefined ? 'private_text_room' : 'text_room';
        const list = collect_plugin_items(client, ctx, room.id);
        append_room_admin_items(client, room, list);
        show_if_non_empty(client, list, e);
    };
}

export function bind_voiceroom_context_menu(
    client: RebuttalClientInternal,
    target: HTMLElement,
    room: v1_shared_room,
): void {
    target.oncontextmenu = (e: MouseEvent) => {
        e.preventDefault();
        const ctx = room.owner !== undefined ? 'private_voice_room' : 'voice_room';
        const list = collect_plugin_items(client, ctx, room.id);

        if (room.id === client.current_voice) {
            list.push({
                text: 'Leave chat',
                class: '',
                callback: () => {
                    client.send.leave_room();
                },
            });
        } else {
            list.push({
                text: 'Join chat',
                class: '',
                callback: () => {
                    client.send.join_room(room.id);
                },
            });
        }

        append_room_admin_items(client, room, list);
        show_if_non_empty(client, list, e);
    };
}

export function bind_message_context_menu(
    client: RebuttalClientInternal,
    target: HTMLElement,
    message: v1_shared_message_real,
): void {
    target.oncontextmenu = (e: MouseEvent) => {
        e.preventDefault();
        if (message.text === '*Message Removed*') {
            return;
        }
        const msg_idx = message.ref.idx;
        const value_id = `${message.ref.room_id}:${msg_idx}`;
        const list = collect_plugin_items(client, 'message', value_id);
        if (message.user_id === client.get_user_uuid() || client.has_perm('changeMessage')) {
            list.push({
                text: 'Edit Message',
                callback: () => {
                    client.popup_change_message(message);
                },
                class: 'contexteditmessage',
            });
        }
        if (message.user_id === client.get_user_uuid() || client.has_perm('removeMessage')) {
            list.push({
                text: 'Delete Message',
                callback: () => {
                    client.send.remove_message(message.ref.room_id, msg_idx);
                },
                class: 'contextremovemessage',
            });
        }

        show_if_non_empty(client, list, e);
    };
}
