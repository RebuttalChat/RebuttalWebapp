import { v4 as uuidv4 } from 'uuid';
import type { ConnUUID } from 'rebuttal-protocol/iface/v0/shared.iface';
import type {
    PeerUUID,
    RoomUUID,
    UserUUID,
    v1_shared_context_type,
    v1_shared_group_change,
    v1_shared_message_ephemeral,
    v1_shared_message_reference,
    v1_shared_message_update,
    v1_shared_room_type,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import type { any_cts_packet } from 'rebuttal-protocol/iface/all.iface';
import type { RemoteDeviceState, VideoPayload } from '../voice/types';
import type { Sender, SocketTransport } from './types';

export function create_sender(get_socket: () => SocketTransport | null): Sender {
    const packet = (json: any_cts_packet): void => {
        const ws = get_socket();
        if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify(json));
        }
    };

    return {
        packet,
        login: (username, password, protocol_to, conn_uuid, device) => {
            packet({
                type: 'login',
                email: username,
                password,
                protocol: protocol_to,
                conn_id: conn_uuid,
                device,
            });
        },
        login_two_factor: (code) => {
            packet({ type: 'login_two_factor', code });
        },
        peer_video: (payload: VideoPayload, to: PeerUUID) => {
            packet({ type: 'peer_video', to, payload });
        },
        peer_device_state: (state: Partial<RemoteDeviceState>) => {
            packet({ type: 'peer_device_state', ...state });
        },
        update_message: (message: v1_shared_message_update) => {
            packet({ type: 'update_message', message });
        },
        context_option: (context: v1_shared_context_type, option: string, value: string) => {
            packet({ type: 'context_option', context, option, value });
        },
        message: (roomid: RoomUUID, message: v1_shared_message_ephemeral, req_id?: string): string => {
            const id = req_id ?? uuidv4();
            packet({ type: 'message', room_id: roomid, message, req_id: id });
            return id;
        },
        get_messages: (roomid: RoomUUID, segment?: number) => {
            packet({ type: 'get_messages', room_id: roomid, segment });
        },
        create_room: (roomname: string, roomtype: v1_shared_room_type, position: number) => {
            packet({ type: 'create_room', room_name: roomname, room_type: roomtype, position });
        },
        join_room: (roomid: RoomUUID) => {
            packet({ type: 'join_room', room_id: roomid });
        },
        leave_room: () => {
            packet({ type: 'leave_room' });
        },
        stage_raise: (value: boolean) => {
            packet({ type: 'stage_raise', value });
        },
        stage_speaker: (peer_id: PeerUUID, value: boolean) => {
            packet({ type: 'stage_speaker', peer_id, value });
        },
        invite: (group_name: string) => {
            packet({ type: 'invite', group_name });
        },
        signup: (invite, friendly_name, username, password, conn_uuid, device) => {
            packet({
                type: 'signup',
                sign_up: invite,
                user_name: friendly_name,
                email: username,
                password,
                conn_id: conn_uuid,
                device,
            });
        },
        remove_message: (roomid: RoomUUID, messageid: number) => {
            packet({ type: 'remove_message', ref: { room_id: roomid, idx: messageid } });
        },
        window_input: (windowid, inputid, value, allinputs) => {
            packet({
                type: 'window_input',
                window_id: windowid,
                input_id: inputid,
                value,
                all_inputs: allinputs,
            });
        },
        update_room: (roomid: RoomUUID, room_name: string, position: number) => {
            packet({ type: 'update_room', room_id: roomid, room_name, position });
        },
        remove_room: (roomid: RoomUUID) => {
            packet({ type: 'remove_room', room_id: roomid });
        },
        update_user: (userid: UserUUID, user_name: string) => {
            packet({ type: 'update_user', user_id: userid, user_name });
        },
        remove_user: (touserid: UserUUID, withvengence: boolean) => {
            packet({ type: 'remove_user', user_id: touserid, with_vengeance: withvengence });
        },
        set_user_group: (userid: UserUUID, group_name: string) => {
            packet({ type: 'set_user_group', user_id: userid, group_name });
        },
        server_mute: (userid: UserUUID, suppress: boolean) => {
            packet({ type: 'server_mute', user_id: userid, suppress });
        },
        create_group: (group_name: string) => {
            packet({ type: 'create_group', group_name });
        },
        update_group: (group_name: string, changes: v1_shared_group_change[]) => {
            packet({ type: 'update_group', group_name, changes });
        },
        remove_group: (group_name: string) => {
            packet({ type: 'remove_group', group_name });
        },
        change_password: (old_password: string, new_password: string, code?: string) => {
            packet({ type: 'change_password', old_password, new_password, code });
        },
        revoke_device: (conn_id: ConnUUID) => {
            packet({ type: 'revoke_device', conn_id });
        },
        begin_two_factor_setup: () => {
            packet({ type: 'begin_two_factor_setup' });
        },
        confirm_two_factor_setup: (code: string) => {
            packet({ type: 'confirm_two_factor_setup', code });
        },
        disable_two_factor: (password: string, code: string) => {
            packet({ type: 'disable_two_factor', password, code });
        },
        list_uploads: (user_id?: UserUUID) => {
            packet({ type: 'list_uploads', user_id });
        },
        delete_upload: (path: string, user_id?: UserUUID) => {
            packet({ type: 'delete_upload', path, user_id });
        },
        set_avatar: (path: string | null) => {
            packet({ type: 'set_avatar', path });
        },
        set_server_image: (path: string | null) => {
            packet({ type: 'set_server_image', path });
        },
        set_server_name: (name: string) => {
            packet({ type: 'set_server_name', name });
        },
        set_server_motd: (message: string) => {
            packet({ type: 'set_server_motd', message });
        },
        set_gravatar_fallback: (gravatar_fallback: string) => {
            packet({ type: 'set_gravatar_fallback', gravatar_fallback });
        },
        set_infinite_signup: (group_name: string | null) => {
            packet({ type: 'set_infinite_signup', group_name });
        },
        set_external_address: (external_domain: string | null, external_port: number | null) => {
            packet({ type: 'set_external_address', external_domain, external_port });
        },
        set_plugin_enabled: (plugin_name: string, enabled: boolean) => {
            packet({ type: 'set_plugin_enabled', plugin_name, enabled });
        },
        set_storage: (storage: string) => {
            packet({ type: 'set_storage', storage });
        },
        delete_account: (password: string, code?: string) => {
            packet({ type: 'delete_account', password, code });
        },
        seen: (ref: v1_shared_message_reference) => {
            packet({ type: 'seen', ref });
        },
        message_react: (ref: v1_shared_message_reference, reaction: string) => {
            packet({ type: 'message_react', ref, reaction });
        },
        public_seen: (value: boolean) => {
            packet({ type: 'public_seen', value });
        },
        create_private_room: (room_type, members, room_name, req_id) => {
            const id = req_id ?? uuidv4();
            packet({
                type: 'create_private_room',
                room_type,
                members,
                room_name,
                req_id: id,
            });
            return id;
        },
        invite_private_room: (room_id: RoomUUID, user_ids: UserUUID[]) => {
            packet({ type: 'invite_private_room', room_id, user_ids });
        },
        leave_private_room: (room_id: RoomUUID, user_id: UserUUID) => {
            packet({ type: 'leave_private_room', room_id, user_id });
        },
    };
}
