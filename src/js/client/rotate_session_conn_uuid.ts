import { ConnUUID } from "rebuttal-protocol/iface/v0/shared.iface";
import { v4 as uuidv4 } from 'uuid';
import { RebuttalClientInternal } from "../types";

export function rotate_session_conn_uuid(this: RebuttalClientInternal): ConnUUID {
    const next = uuidv4();
    this.session_conn_uuid = next;
    if (this.app.is_running_in_electron()) {
        void window.ipc?.invoke("profiles:upsert", {
            profile_id: this.connection_id,
            hostname: this.hostname.href,
            conn_uuid: next,
            username: this.username ?? "",
            password: this.remember_password ? this.password : undefined,
            remember_password: this.remember_password,
            autoconnect: this.autoconnect,
            server_name: this.server_name,
            server_image: this.server_image_url,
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