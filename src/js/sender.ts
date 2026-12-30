import { type any_cts_packet } from "rebuttal-protocol/iface/all.iface";
import {
    type ConnUUID,
    type v0_shared_device,
} from "rebuttal-protocol/iface/v0/shared.iface";
import {
    PeerUUID,
    type RoomUUID,
    type UserUUID,
    type v1_shared_context_type,
    type v1_shared_group_change,
    type v1_shared_message_ephemeral,
    type v1_shared_message_reference,
    type v1_shared_message_update,
    type v1_shared_room_type,
} from "rebuttal-protocol/iface/v1/shared.iface";

import { type Sender, type VideoPayload } from "./types.ts";

function make_req_id(): string {
    return crypto.randomUUID();
}

export function create_sender(): Sender {
    return {
        ws: null,
        packet: function (json: any_cts_packet): void {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify(json));
            } else {
                console.log("Send without websocket open");
            }
        },
        login: function (email: string, password: string, protocol: string, conn_id: ConnUUID, device: v0_shared_device) {
            this.packet({ type: 'login', email, password, protocol, conn_id, device });
        },
        login_two_factor: function (code: string) {
            this.packet({ type: 'login_two_factor', code });
        },
        peer_video: function (payload: VideoPayload, to: PeerUUID) {
            this.packet({ type: 'peer_video', to, payload });
        },
        peer_device_state: function (state: { webcam?: boolean; audio?: boolean; livestream?: string | null; talking?: boolean }) {
            this.packet({ type: 'peer_device_state', ...state });
        },
        update_message: function (message: v1_shared_message_update) {
            this.packet({ type: 'update_message', message });
        },
        context_option: function (context: v1_shared_context_type, option: string, value: string) {
            this.packet({ type: 'context_option', context, option, value });
        },
        message: function (room_id: RoomUUID, message: v1_shared_message_ephemeral, req_id: string = make_req_id()): string {
            this.packet({ type: 'message', room_id, message, req_id });
            return req_id;
        },
        message_react: function (ref: v1_shared_message_reference, reaction: string) {
            this.packet({ type: 'message_react', ref, reaction });
        },
        seen: function (ref: v1_shared_message_reference) {
            this.packet({ type: 'seen', ref });
        },
        public_seen: function (value: boolean) {
            this.packet({ type: 'public_seen', value });
        },
        create_private_room: function (
            room_type: v1_shared_room_type,
            members: UserUUID[],
            room_name?: string,
            req_id: string = make_req_id(),
        ): string {
            this.packet({ type: 'create_private_room', room_type, room_name, members, req_id });
            return req_id;
        },
        invite_private_room: function (room_id: RoomUUID, user_ids: UserUUID[]) {
            this.packet({ type: 'invite_private_room', room_id, user_ids });
        },
        leave_private_room: function (room_id: RoomUUID, user_id: UserUUID) {
            this.packet({ type: 'leave_private_room', room_id, user_id });
        },
        get_messages: function (room_id: RoomUUID, segment?: number) {
            this.packet({ type: 'get_messages', room_id, segment });
        },
        create_room: function (room_name: string, room_type: v1_shared_room_type, position: number) {
            this.packet({ type: 'create_room', room_name, room_type, position });
        },
        join_room: function (room_id: RoomUUID) {
            this.packet({ type: 'join_room', room_id });
        },
        leave_room: function () {
            this.packet({ type: 'leave_room' });
        },
        stage_raise: function (value: boolean) {
            this.packet({ type: 'stage_raise', value });
        },
        stage_speaker: function (peer_id: PeerUUID, value: boolean) {
            this.packet({ type: 'stage_speaker', peer_id, value });
        },
        invite(group_name: string) {
            this.packet({ type: 'invite', group_name });
        },
        signup(sign_up: string, user_name: string, email: string, password: string, conn_id: ConnUUID, device: v0_shared_device) {
            this.packet({ type: 'signup', sign_up, user_name, email, password, conn_id, device });
        },
        remove_message(room_id: RoomUUID, idx: number) {
            this.packet({ type: 'remove_message', ref: { room_id, idx } });
        },
        window_input(window_id: string, input_id: string, value: string, all_inputs: { [key: string]: string }) {
            this.packet({ type: 'window_input', window_id, input_id, value, all_inputs });
        },
        update_room: function (room_id: RoomUUID, room_name: string, position: number) {
            this.packet({ type: 'update_room', room_id, room_name, position });
        },
        remove_room: function (room_id: RoomUUID) {
            this.packet({ type: 'remove_room', room_id });
        },
        update_user: function (user_id: UserUUID, user_name: string) {
            this.packet({ type: 'update_user', user_id, user_name });
        },
        remove_user: function (user_id: UserUUID, with_vengeance: boolean) {
            this.packet({ type: 'remove_user', user_id, with_vengeance });
        },
        set_user_group: function (user_id: UserUUID, group_name: string) {
            this.packet({ type: 'set_user_group', user_id, group_name });
        },
        server_mute: function (user_id: UserUUID, suppress: boolean) {
            this.packet({ type: 'server_mute', user_id, suppress });
        },
        create_group: function (group_name: string) {
            this.packet({ type: 'create_group', group_name });
        },
        update_group: function (group_name: string, changes: v1_shared_group_change[]) {
            this.packet({ type: 'update_group', group_name, changes });
        },
        remove_group: function (group_name: string) {
            this.packet({ type: 'remove_group', group_name });
        },
        revoke_device: function (conn_id: ConnUUID) {
            this.packet({ type: 'revoke_device', conn_id });
        },
        begin_two_factor_setup: function () {
            this.packet({ type: 'begin_two_factor_setup' });
        },
        confirm_two_factor_setup: function (code: string) {
            this.packet({ type: 'confirm_two_factor_setup', code });
        },
        disable_two_factor: function (password: string, code: string) {
            this.packet({ type: 'disable_two_factor', password, code });
        },
        change_password: function (old_password: string, new_password: string, code?: string) {
            this.packet({ type: 'change_password', old_password, new_password, code });
        },
        delete_account: function (password: string, code?: string) {
            this.packet({ type: 'delete_account', password, code });
        },
        list_uploads: function (user_id?: UserUUID) {
            this.packet({ type: 'list_uploads', user_id });
        },
        delete_upload: function (path: string, user_id?: UserUUID) {
            this.packet({ type: 'delete_upload', path, user_id });
        },
        set_avatar: function (path: string | null) {
            this.packet({ type: 'set_avatar', path });
        },
        set_server_image: function (path: string | null) {
            this.packet({ type: 'set_server_image', path });
        },
        set_server_name: function (name: string) {
            this.packet({ type: 'set_server_name', name });
        },
        set_server_motd: function (message: string) {
            this.packet({ type: 'set_server_motd', message });
        },
        set_gravatar_fallback: function (gravatar_fallback: string) {
            this.packet({ type: 'set_gravatar_fallback', gravatar_fallback });
        },
        set_infinite_signup: function (group_name: string | null) {
            this.packet({ type: 'set_infinite_signup', group_name });
        },
        set_external_address: function (external_domain: string | null, external_port: number | null) {
            this.packet({ type: 'set_external_address', external_domain, external_port });
        },
        set_plugin_enabled: function (plugin_name: string, enabled: boolean) {
            this.packet({ type: 'set_plugin_enabled', plugin_name, enabled });
        },
        set_storage: function (storage: string) {
            this.packet({ type: 'set_storage', storage });
        },
    };
}
