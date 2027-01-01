import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function is_in_voice_room(this: RebuttalClientInternal, voice_room: RoomUUID) {
    return this.current_voice == voice_room;
};