import {
    type v1_shared_context_type,
    type v1_shared_message_real,
    type v1_shared_room,
    type v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import {
    type ContextMenu,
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
    const sources: { ctx: v1_shared_context_type; items: ContextMenu[] }[] = [];

    if (type === 'text_room' || type === 'voice_room') {
        sources.push({ ctx: 'room', items: client.context_menus.get('room') ?? [] });
    }
    const map_key = type === 'text_room' ? 'textroom' : (type === 'voice_room' ? 'voiceroom' : type);
    sources.push({ ctx: type, items: client.context_menus.get(map_key) ?? [] });

    for (const source of sources) {
        for (const option of source.items) {
            if (option.permission_required !== '' && !client.has_perm(option.permission_required)) {
                continue;
            }
            list.push({
                text: option.label,
                class: '',
                callback: () => {
                    client.send.context_option(source.ctx, option.option, id);
                },
            });
        }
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
    if (client.has_perm('renameRoom')) {
        list.push({
            text: 'Rename Room',
            class: '',
            callback: () => {
                client.window_mgr?.open_rename_room(room.name, (new_name) => {
                    client.send.update_room(room.id, new_name);
                });
            },
        });
    }
    if (client.has_perm('removeRoom')) {
        list.push({
            text: 'Delete Room',
            class: 'contextremoveroom',
            callback: () => {
                client.window_mgr?.open_confirm(
                    'Delete Room',
                    `Are you sure you want to delete "${room.name}"? This cannot be undone.`,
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
        const list = collect_plugin_items(client, 'text_room', room.id);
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
        const list = collect_plugin_items(client, 'voice_room', room.id);

        if (room.id === client.current_voice) {
            list.push({
                text: 'Leave chat',
                class: '',
                callback: () => {
                    client.voluntary_voice_leave = true;
                    client.send.leave_room();
                },
            });
        } else {
            list.push({
                text: 'Join chat',
                class: '',
                callback: () => {
                    client.pending_voice_room = room.id;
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
        if (message.text === '*Message Removed*' || message.idx === null) {
            return;
        }
        const msg_idx = message.idx;
        const value_id = `${message.room_id}:${msg_idx}`;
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
                    client.send.remove_message(message.room_id, msg_idx);
                },
                class: 'contextremovemessage',
            });
        }

        show_if_non_empty(client, list, e);
    };
}
