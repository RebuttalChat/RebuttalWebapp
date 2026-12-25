import { UserUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function autocomplete(this: RebuttalClientInternal, userid: UserUUID | null) {
    if (this.autocompleteing && this.autocompletestart != null) {
        if (this.el.text_input == null) {
            return;
        }
        if (!this.el.text_input.selectionStart) {
            return;
        }
        const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart);
        const user_list = this.get_users_by_partial_name(so_far);
        const user = userid != null ? this.get_user_by_uuid(userid) : user_list[this.autocompleteselection];
        if (user == null) {
            return;
        }
        this.autocompleteing = false;
        let text = this.el.text_input.value;
        let endtext = text.substring(this.el.text_input.selectionStart, text.length);
        if (endtext.length < 1) {
            endtext = " ";
        }
        text = text.substring(0, this.autocompletestart) + user.name + endtext;
        this.cached_tags.push(user.id);
        this.el.text_input.value = text;
        this.el.text_input.selectionEnd = this.el.text_input.selectionStart = text.length;
        this.update_autocomplete(null);
    }

};