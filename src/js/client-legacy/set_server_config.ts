import { v1_shared_server_config } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import { refresh_server_settings_ui } from "../server_settings_ui";

export function set_server_config(this: RebuttalClientInternal, config: v1_shared_server_config): void {
    this.server_config = config;
    refresh_server_settings_ui();
    document.dispatchEvent(new CustomEvent('rebuttal:server-config-updated', { detail: { client: this } }));
};