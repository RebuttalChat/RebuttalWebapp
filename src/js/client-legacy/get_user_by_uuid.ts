import { UserUUID, v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_user_by_uuid(this: RebuttalClientInternal, uuid: UserUUID | null): v1_shared_user | null {
    if (uuid == null) {
        return null;
    }
    for (const user of this.user_list) {
        if (user.id == uuid) {
            return user;
        }
    }
    return null;
};