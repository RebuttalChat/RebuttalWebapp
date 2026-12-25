import { RebuttalClientInternal } from "../types";

export function show_login_two_factor(this: RebuttalClientInternal) {
    this.hide_popups();

    this.el.core_view.style.display = "none";
    this.el.login_view.style.display = "";
    this.el.signup_view.style.display = 'none';

    this.el.login_twofa.style.display = 'block';
    this.el.login_twofa_label.style.display = 'block';
}