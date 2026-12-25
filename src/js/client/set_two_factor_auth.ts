import { refresh_server_settings_ui } from "../server_settings_ui";
import { RebuttalClientInternal } from "../types";

export function set_two_factor_enabled(this: RebuttalClientInternal, enabled: boolean): void {
    this.two_factor_enabled = enabled;
    if (enabled) {
        this.pending_two_factor_secret = null;
        this.pending_two_factor_uri = null;
    }
    refresh_server_settings_ui();
    document.dispatchEvent(new CustomEvent('rebuttal:2fa-updated', { detail: { client: this } }));
};