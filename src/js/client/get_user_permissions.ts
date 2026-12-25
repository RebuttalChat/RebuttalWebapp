import { RebuttalClientInternal } from "../types";

export function get_user_permissions(this: RebuttalClientInternal): string[] {
    return this.user_permissions;
};