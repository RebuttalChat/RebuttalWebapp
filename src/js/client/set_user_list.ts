import { v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_user_list(this: RebuttalClientInternal, userlist: v1_shared_user[]) {
    this.user_list = userlist;
    this.populate_user_list();
};