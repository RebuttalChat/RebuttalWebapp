import { v1_shared_room } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_current_voice_room(this: RebuttalClientInternal): v1_shared_room | null {
    if (this.current_voice != null) {
        for (const room of this.room_list) {
            if (room.id == this.current_voice) {
                return room;
            }
        }
    }
    return null;
};