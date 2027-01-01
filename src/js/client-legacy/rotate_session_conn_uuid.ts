import { ConnUUID } from "rebuttal-protocol/iface/v0/shared.iface";
import { v4 as uuidv4 } from 'uuid';
import { RebuttalClientInternal } from "../types";

export function rotate_session_conn_uuid(this: RebuttalClientInternal): ConnUUID {
    const next = uuidv4();
    this.session_conn_uuid = next;
    if (this.app.is_running_in_electron()) {
        void window.ipc?.invoke("profiles:upsert", {
            profile_id: this.connection_id,
            conn_uuid: next,
        });
        return next;
    }
    try {
        window.localStorage.setItem(`rebuttal_conn_uuid_${this.hostname.origin}`, next);
    } catch {
        // ignore storage errors
    }
    return next;
};