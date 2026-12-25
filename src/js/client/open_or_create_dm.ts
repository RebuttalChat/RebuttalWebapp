import { UserUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function open_or_create_dm(this: RebuttalClientInternal, user_id: UserUUID, room_type: 'text' | 'voice') {
    const req_id = this.send.create_private_room(room_type, [user_id]);
    this.pending_private_rooms.set(req_id, (room_id) => {
        if (room_id) {
            this.set_current_view(room_id);
            if (room_type === 'voice') {
                this.send.join_room(room_id);
            }
        }
    });
};