import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_current_voice_room(this: RebuttalClientInternal, room: RoomUUID | null) {
    const was_in_voice = this.current_voice !== null;
    if (this.current_voice && (!room || room != this.current_voice)) {
        this.close_connections();
    }
    this.current_voice = room;
    if (was_in_voice && room === null) {
        this.get_app().stop_all_devices();
        return;
    }
    this.get_app().update_device_state();
};