import { RebuttalClientInternal } from "../types";

export function set_user_permissions(this: RebuttalClientInternal, data: string[]) {
    this.user_permissions = data;
    this.update_perms();
};