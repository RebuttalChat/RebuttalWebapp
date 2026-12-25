import { v1_shared_server_config } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_server_config(this: RebuttalClientInternal): v1_shared_server_config | null {
    return this.server_config;
};
