import { RebuttalClientInternal } from "../types";

export function has_perm(this: RebuttalClientInternal, perm: string): boolean {
    return this.user_permissions.indexOf(perm) > -1;
};