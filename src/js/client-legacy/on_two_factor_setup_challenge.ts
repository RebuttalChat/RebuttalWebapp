import { refresh_server_settings_ui } from "../server_settings_ui";
import { RebuttalClientInternal } from "../types";

export function on_two_factor_setup_challenge(this: RebuttalClientInternal, secret: string, otpauth_uri: string): void {
    this.pending_two_factor_secret = secret;
    this.pending_two_factor_uri = otpauth_uri;
    refresh_server_settings_ui();
    document.dispatchEvent(new CustomEvent('rebuttal:2fa-challenge', { detail: { client: this, secret, otpauth_uri } }));
};