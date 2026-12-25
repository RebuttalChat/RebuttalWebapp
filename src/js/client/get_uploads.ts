import { v1_shared_upload } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_uploads(this: RebuttalClientInternal): v1_shared_upload[] {
    return this.uploads;
};