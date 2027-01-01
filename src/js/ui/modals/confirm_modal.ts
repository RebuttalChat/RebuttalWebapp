import template_confirm from '../../../templates/local-window-confirm.html';
import { hydrate_template } from '../dom';
import type { WindowManager } from '../window_manager';

export function open_confirm_modal(
    wm: WindowManager,
    conn_id: string,
    title: string,
    prompt: string,
    confirm_label: string,
    on_confirm: (checked: boolean) => void,
    checkbox_label?: string,
): void {
    const { root: body } = hydrate_template(template_confirm, {
        client: conn_id,
    });
    const prompt_el = body.querySelector('.window-text');
    if (prompt_el) {
        prompt_el.textContent = prompt;
    }
    const checkbox = body.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const checkbox_span = body.querySelector<HTMLElement>('label span');
    if (checkbox && checkbox_label) {
        if (checkbox_span) {
            checkbox_span.textContent = checkbox_label;
        }
    } else if (checkbox) {
        const label_el = checkbox.closest('label');
        if (label_el) {
            label_el.style.display = 'none';
        }
    }

    wm.present_local({
        title,
        width: 420,
        body,
        actions: [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
            {
                label: confirm_label,
                style: 'destructive',
                closeWindow: true,
                on_click: () => {
                    on_confirm(Boolean(checkbox?.checked));
                },
            },
        ],
    });
}
