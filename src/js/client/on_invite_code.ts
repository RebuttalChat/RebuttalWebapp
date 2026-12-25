import { RebuttalClientInternal } from "../types";

export function on_invite_code(this: RebuttalClientInternal, invite_code: string) {
    const url = this.get_server_url();
    const invite_url = `https://${url.hostname}${url.port ? ':' + url.port : ''}/?invite=${invite_code}`;
    this.window_mgr?.set_invite_result(invite_url);
};