import { v1_shared_room } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_room_list(this: RebuttalClientInternal): v1_shared_room[] {
    return this.room_list;
};