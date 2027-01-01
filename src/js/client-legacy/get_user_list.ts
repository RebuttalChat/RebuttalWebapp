import { v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_user_list(this: RebuttalClientInternal): v1_shared_user[] {
    return this.user_list;
};