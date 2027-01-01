import { UserUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_user_uuid(this: RebuttalClientInternal,
    userid: UserUUID) {
    this.user_uuid = userid;
}