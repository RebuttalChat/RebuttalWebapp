import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_earliest_text_segment(this: RebuttalClientInternal, roomid: RoomUUID): number | undefined {
    const room_messages = this.messages.get(roomid);
    if (room_messages == undefined) {
        return undefined;
    }
    const keys = room_messages.keys();
    const seg_id = Math.min(...keys);
    return seg_id;
};