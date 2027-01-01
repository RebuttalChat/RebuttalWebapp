import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function on_private_room_receipt(this: RebuttalClientInternal, req_id: string, room_id?: RoomUUID) {
    const cb = this.pending_private_rooms.get(req_id);
    if (cb) {
        this.pending_private_rooms.delete(req_id);
        cb(room_id);
    } else if (room_id) {
        this.set_current_view(room_id);
    }
};