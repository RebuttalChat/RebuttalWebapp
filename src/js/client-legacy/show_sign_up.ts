import type { RebuttalClientInternal } from "../types";
export function show_sign_up(this: RebuttalClientInternal): void {
    this.hide_popups();
    this.el.login_view.style.display = "none";
    this.el.core_view.style.display = "none";
    this.el.signup_view.style.display = '';
};