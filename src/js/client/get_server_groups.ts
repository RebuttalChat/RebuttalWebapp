import { v1_shared_groups_list } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_server_groups(this: RebuttalClientInternal): v1_shared_groups_list {
    return this.server_groups;
};