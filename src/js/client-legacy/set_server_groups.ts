import { v1_shared_groups_list } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import { refresh_server_settings_ui } from "../server_settings_ui";

export function set_server_groups(this: RebuttalClientInternal, groups: v1_shared_groups_list) {
    this.server_groups = groups;

    this.el.invite_user_groups.replaceChildren();
    for (const group_name of Object.keys(groups)) {
        const option = this.reconstitute("<option value='{{value}}'>{{value}}</option>", { value: group_name });
        this.el.invite_user_groups.appendChild(option);
    }
    refresh_server_settings_ui();

};
