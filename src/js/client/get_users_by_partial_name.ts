import { v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_users_by_partial_name(this: RebuttalClientInternal, bit: string): v1_shared_user[] {
    const ret: v1_shared_user[] = [];
    for (const user of this.user_list) {
        if (user.name.toLowerCase().indexOf(bit.toLowerCase()) == 0) {
            ret.push(user);
        }
    };
    return ret;
};