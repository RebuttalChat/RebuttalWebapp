import { RebuttalClientInternal } from "../types";

export function set_server_image(this: RebuttalClientInternal, img_url: string): void {
    this.server_image_url = img_url;
    this.el.login_image.src = img_url;
    this.el.signup_image.src = img_url;
};