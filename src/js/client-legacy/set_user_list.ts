import { v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import { resolve_asset_url } from "../client_helpers";

export function set_user_list(this: RebuttalClientInternal, userlist: v1_shared_user[]) {
    const is_electron = this.get_app().is_running_in_electron();
    for (const user of userlist) {
        if (user.avatar) {
            user.avatar = resolve_asset_url(this.hostname, is_electron, user.avatar);
        }
    }
    this.user_list = userlist;
    this.populate_user_list();
};