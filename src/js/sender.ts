import { type any_cts_packet } from "rebuttal-protocol/iface/all.iface";
import {
    type RoomUUID,
    type UserUUID,
    type v1_shared_context_type,
    type v1_shared_group_change,
    type v1_shared_message_ephemeral,
    type v1_shared_message_update
} from "rebuttal-protocol/iface/v1/shared.iface";
import { type Sender, type VideoPayload } from "./types";


export function create_sender(): Sender {
    return {
        ws: null,
        packet: function (json: any_cts_packet): void {
            this.ws?.send(JSON.stringify(json));
        },
        login: function (email: string, password: string, protocol: string) {
            this.packet({ type: 'login', email, password, protocol });
        },
        video: function (payload: VideoPayload, touserid: UserUUID) {
            console.log({ type: 'video', touserid, payload })
            const payload_str = payload as string;
            this.packet({ type: 'video', touserid, payload: payload_str });
        },
        letmesee: function (touserid: UserUUID, message: boolean) {
            this.packet({ type: 'letmesee', touserid, message });
        },
        chatdev: function (audio: boolean, video: boolean) {
            this.packet({ type: 'chatdev', audio, video });
        },
        update_message: function (message: v1_shared_message_update) {
            this.packet({ type: 'updatemessage', message })
        },
        contextoption: function (context: v1_shared_context_type, option: string, value: string) {
            this.packet({ type: 'contextoption', context, option, value });
        },
        message: function (roomid: RoomUUID, message: v1_shared_message_ephemeral) {
            this.packet({ type: 'message', roomid, message, filename: null, rawfile: null });
        },
        message_with_upload: function (roomid: RoomUUID, message: v1_shared_message_ephemeral, filename: string, rawfile: string) {
            this.packet({ type: 'message', roomid, message, filename, rawfile });
        },
        get_messages: function (roomid: RoomUUID, segment?: number) {
            this.packet({ type: 'getmessages', roomid, segment });
        },
        create_room: function (room_name: string, room_type: "voice" | "text", position: number) {
            this.packet({ type: 'createroom', roomName: room_name, roomType: room_type, position })
        },
        join_room: function (roomid: RoomUUID) {
            this.packet({ type: 'joinroom', roomid });
        },
        leave_room: function () {
            this.packet({ type: 'leaveroom' });
        },
        invite(group_name: string) {
            this.packet({ type: 'invite', groupName: group_name });
        },
        signup(sign_up: string, user_name: string, email: string, password: string) {
            this.packet({ type: 'signup', signUp: sign_up, userName: user_name, email, password })
        },
        talking(talking: boolean) {
            this.packet({ type: "talking", talking });
        },
        golive(livestate: boolean, livelabel: string) {
            this.packet({ type: "golive", livestate, livelabel })
        },
        remove_message(roomid: RoomUUID, messageid: number) {
            this.packet({ type: 'removemessage', roomid, messageid });
        },
        window_input(windowid: string, inputid: string, value: string, allinputs: { [key: string]: string }) {
            this.packet({ type: 'windowinput', windowid, inputid, value, allinputs });
        },
        update_room: function (roomid: RoomUUID, room_name: string) {
            this.packet({ type: 'updateroom', roomid, roomName: room_name });
        },
        remove_room: function (roomid: RoomUUID) {
            this.packet({ type: 'removeroom', roomid });
        },
        update_user: function (userid: UserUUID, user_name: string) {
            this.packet({ type: 'updateuser', userid, userName: user_name });
        },
        remove_user: function (touserid: UserUUID, withvengence: boolean) {
            this.packet({ type: 'removeuser', touserid, withvengence });
        },
        set_user_group: function (userid: UserUUID, group_name: string) {
            this.packet({ type: 'setusergroup', userid, groupName: group_name });
        },
        server_mute: function (userid: UserUUID, suppress: boolean) {
            this.packet({ type: 'servermute', userid, suppress });
        },
        create_group: function (group_name: string) {
            this.packet({ type: 'creategroup', groupName: group_name });
        },
        update_group: function (group_name: string, changes: v1_shared_group_change[]) {
            this.packet({ type: 'updategroup', groupName: group_name, changes });
        },
        remove_group: function (group_name: string) {
            this.packet({ type: 'removegroup', groupName: group_name });
        },


    }
}