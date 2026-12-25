import { UserUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function user_is_me(this: RebuttalClientInternal, user: UserUUID | null) {
    if (user == null) {
        return false;
    }
    return user == this.user_uuid;
};