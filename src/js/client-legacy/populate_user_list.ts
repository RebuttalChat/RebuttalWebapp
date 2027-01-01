import { bind_user_context_menu } from "../context_menus";
import { RebuttalClientInternal } from "../types";
import client_template_user_selector from "../../templates/client-user-selector.html";
export function populate_user_list(this: RebuttalClientInternal) {
    const valid_ids = new Set(
        this.user_list.map((u) => `${this.connection_id}-user-${u.id}-selector`),
    );
    for (const child of [...this.el.user_list.querySelectorAll('.user-selector')]) {
        if (!valid_ids.has(child.id)) {
            child.remove();
        }
    }
    for (const user of this.user_list) {
        const user_label = this.get_or_reconstitute(
            this.connection_id + "-user-" + user.id + "-selector",
            client_template_user_selector,
            {
                userid: user.id,
                username: user.name,
            }
        );

        const user_text = <HTMLDivElement>user_label.getElementsByClassName("user-selector-text")[0];
        const user_img = <HTMLImageElement>user_label.getElementsByClassName('user-selector-image')[0];
        user_text.textContent = user.name;
        if (user.avatar) {
            user_img.src = user.avatar;
        }

        bind_user_context_menu(this, user_label, user);

        if (user_label.parentElement != this.el.user_list) {
            this.el.user_list.appendChild(user_label);
        }
    }
};