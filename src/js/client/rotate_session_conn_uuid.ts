import { ConnUUID } from "rebuttal-protocol/iface/v0/shared.iface";
import { v4 as uuidv4 } from 'uuid';
import { RebuttalClientInternal } from "../types";

export function rotate_session_conn_uuid(this: RebuttalClientInternal): ConnUUID {
    const next = uuidv4();
    this.session_conn_uuid = next;
    try {
        window.localStorage.setItem(`rebuttal_conn_uuid_${this.hostname.origin}`, next);
    } catch {

        // ignore storage errors
    }
    return next;
};