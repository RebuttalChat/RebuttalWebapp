import template_edit_message from '../../../templates/local-window-edit-message.html';
import { hydrate_template } from '../dom';
import type { WindowManager } from '../window_manager';

export function open_edit_message_modal(
    wm: WindowManager,
    conn_id: string,
    current_text: string,
    on_save: (new_text: string) => void,
): void {
    const { root: body } = hydrate_template(template_edit_message, {
        client: conn_id,
    });
    const textarea = body.querySelector<HTMLTextAreaElement>('textarea');
    if (textarea) {
        textarea.value = current_text;
    }
    const commit = () => {
        if (!textarea) return;
        on_save(textarea.value);
        wm.hide_overlay();
    };
    if (textarea) {
        textarea.onkeydown = (e: KeyboardEvent) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                wm.hide_overlay();
            }
        };
    }
    wm.present_local({
        title: 'Edit Message',
        width: 460,
        body,
        actions: [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
            {
                label: 'Save',
                style: 'suggested',
                closeWindow: false,
                on_click: commit,
            },
        ],
    });
    textarea?.focus();
}
