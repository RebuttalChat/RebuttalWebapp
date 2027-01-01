import { refresh_server_settings_ui } from "../server_settings_ui";
import { RebuttalClientInternal } from "../types";

export function update_perms(this: RebuttalClientInternal) {
    this.el.add_room_button.style.display = this.has_perm("createRoom") ? '' : 'none';
    this.el.add_private_room_button.style.display = this.has_perm("createPrivateRoom") ? '' : 'none';
    this.el.add_user_button.style.display = this.has_perm("inviteUserAny") ? '' : 'none';
    refresh_server_settings_ui();
};