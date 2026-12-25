import client_template_text_complete from '../../templates/client-text-autocomplete.html';
import { v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function update_autocomplete(this: RebuttalClientInternal, userlist: v1_shared_user[] | null) {
    let count = 0;
    if (this.el.text_auto_complete == null) {
        return;
    }
    if (userlist == null) {
        this.el.text_auto_complete.style.display = 'none';
        this.el.text_auto_complete.textContent = '';
        return;
    }
    this.el.text_auto_complete.style.display = '';
    this.el.text_auto_complete.innerHTML = '';
    for (const user of userlist) {
        const selected = (count == this.autocompleteselection) ? "selected" : "";
        const complete = this.get_or_reconstitute(this.connection_id + "-complete-" + user.id, client_template_text_complete, { selected, userid: user.id, username: user.name, src: "" + user.avatar });
        complete.onclick = () => {
            this.autocomplete(user.id);
        }
        this.el.text_auto_complete.appendChild(complete);
        count++;
    }
};