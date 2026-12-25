import { RebuttalClientInternal } from "../types";

export function show_app(this: RebuttalClientInternal) {
    this.el.core_view.style.display = "";
    this.el.login_view.style.display = "none";
    this.el.signup_view.style.display = 'none';
}