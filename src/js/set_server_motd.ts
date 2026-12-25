import { RebuttalClientInternal } from "./types";

export function set_server_motd(this: RebuttalClientInternal, motd: string): void {
    this.server_motd = motd;
    this.el.login_desc.textContent = motd;
    this.el.signup_desc.textContent = motd;
};