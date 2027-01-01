import { RebuttalClientInternal } from "../types";

export function get_login(this: RebuttalClientInternal): string {
    return this.user_email;
};