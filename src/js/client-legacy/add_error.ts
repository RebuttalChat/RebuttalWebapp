import { RebuttalClientInternal } from "../types";

export function add_error(this: RebuttalClientInternal, message: string) {
    const existing = this.el.signup_reply.textContent
        ? this.el.signup_reply.textContent.split("\n")
        : [];
    const updated = [...existing, message].slice(-2).join("\n");

    this.el.login_reply.textContent = this.el.signup_reply.textContent = updated;
}