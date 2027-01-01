import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_current_view_uuid(this: RebuttalClientInternal): RoomUUID | null {
    return this.current_view;
};