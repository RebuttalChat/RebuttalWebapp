import { ConnUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_session_conn_uuid(this: RebuttalClientInternal): ConnUUID {
    return this.session_conn_uuid;
};