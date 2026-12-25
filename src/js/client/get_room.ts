import { RoomUUID, v1_shared_room } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_room(this: RebuttalClientInternal, roomid: RoomUUID): v1_shared_room | null {
    for (const room of this.room_list) {
        if (room.id == roomid) {
            return room;
        }
    }
    return null;
};