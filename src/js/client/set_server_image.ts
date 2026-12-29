import { RebuttalClientInternal } from "../types";
import { resolve_asset_url } from "../client_helpers";

export function set_server_image(this: RebuttalClientInternal, img_url: string): void {
    const is_electron = this.app.is_running_in_electron();
    const resolved = img_url
        ? resolve_asset_url(this.hostname, is_electron, img_url)
        : `img/${this.app.get_settings().get_theme()}/no-server-icon.svg`;

    this.server_image_url = resolved;
    this.el.login_image.src = resolved;
    this.el.signup_image.src = resolved;

    const tab_icon = document.getElementById(`${this.connection_id}-server-icon`);
    if (tab_icon instanceof HTMLImageElement) {
        tab_icon.src = resolved;
        if (img_url) {
            delete tab_icon.dataset.src;
        } else {
            tab_icon.dataset.src = "no-server-icon.svg";
        }
    }

    if (is_electron) {
        void window.ipc?.invoke("profiles:upsert", {
            profile_id: this.connection_id,
            hostname: this.hostname.href,
            conn_uuid: this.session_conn_uuid,
            username: this.username ?? "",
            password: this.remember_password ? this.password : undefined,
            remember_password: this.remember_password,
            autoconnect: this.autoconnect,
            server_name: this.server_name,
            server_image: img_url ? resolved : undefined,
        });
    }
};
