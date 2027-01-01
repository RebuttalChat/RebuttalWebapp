import { UserUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_user_uuid(this: RebuttalClientInternal): UserUUID | null {
    return this.user_uuid;
};
