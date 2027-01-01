import { RebuttalClientInternal } from "../types";

export function clear_errors(this: RebuttalClientInternal) {
    this.el.login_reply.textContent = '';
    this.el.signup_reply.textContent = '';
};