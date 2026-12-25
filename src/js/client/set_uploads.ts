import { v1_shared_upload } from "rebuttal-protocol/iface/v1/shared.iface";
import { refresh_server_settings_ui } from "../server_settings_ui";
import { RebuttalClientInternal } from "../types";

export function set_uploads(this: RebuttalClientInternal, uploads: v1_shared_upload[]): void {
    this.uploads = uploads;
    refresh_server_settings_ui();
    document.dispatchEvent(new CustomEvent('rebuttal:uploads-updated', { detail: { client: this } }));
};