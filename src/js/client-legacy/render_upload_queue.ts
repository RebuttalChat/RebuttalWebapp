import { RebuttalClientInternal } from "../types";
import client_template_dnd_item from '../../templates/client-dnd-item.html';

export function render_upload_queue(this: RebuttalClientInternal) {
    const outer = this.el.dnd_outer;
    const list = this.el.dnd;
    if (!outer || !list) return;
    list.replaceChildren();
    if (this.cached_file_uploads.length === 0) {
        outer.style.display = 'none';
        return;
    }
    outer.style.display = 'flex';
    this.cached_file_uploads.forEach((file, index) => {
        const item = this.reconstitute(client_template_dnd_item, { name: file.name });
        const img = item.querySelector<HTMLImageElement>('.dnd-preview-thumb');
        const badge = item.querySelector<HTMLElement>('.dnd-preview-badge');
        const remove_btn = item.querySelector<HTMLButtonElement>('.dnd-preview-remove');

        if (file.type.startsWith('image/')) {
            badge?.remove();
            if (img) {
                const obj_url = URL.createObjectURL(file);
                img.src = obj_url;
                img.onload = () => URL.revokeObjectURL(obj_url);
            }
        } else {
            img?.remove();
        }

        if (remove_btn) {
            remove_btn.onclick = () => {
                this.cached_file_uploads.splice(index, 1);
                this.render_upload_queue();
            };
        }

        list.appendChild(item);
    });
};