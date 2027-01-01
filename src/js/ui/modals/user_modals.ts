import { toCanvas } from 'qrcode';
import type { ClientEngine } from '../../client/types';
import template_invite from '../../../templates/local-window-invite.html';
import template_user_group from '../../../templates/local-window-user-group.html';
import { hydrate_template } from '../dom';
import type { WindowManager } from '../window_manager';


type InviteModalRefKey = 'group-select' | 'result-box' | 'invite-url' | 'invite-qr';

export function open_create_invite_modal(
    wm: WindowManager,
    client: ClientEngine,
): void {
    const { root: body, refs } = hydrate_template<InviteModalRefKey>(template_invite, {
        client: client.profile_id,
    });
    const select = refs['group-select'] as HTMLSelectElement;
    const result_box = refs['result-box'];
    const url_el = refs['invite-url'];
    const qr_canvas = refs['invite-qr'] as HTMLCanvasElement;

    for (const g of Object.keys(client.get_server_groups())) {
        const opt = document.createElement('option');
        opt.value = g;
        opt.textContent = g;
        select.appendChild(opt);
    }

    url_el.onclick = () => {
        if (url_el.textContent) {
            void navigator.clipboard?.writeText(url_el.textContent);
        }
    };

    const unsub = client.on('client:invite_code', ({ invite_code }) => {
        const invite_url = new URL(client.hostname.origin);
        invite_url.searchParams.set('invite', invite_code);
        const link = invite_url.toString();
        url_el.textContent = link;
        result_box.style.display = '';
        // eslint-disable-next-line @typescript-eslint/no-unsafe-call
        void toCanvas(qr_canvas, link, { width: 180 });
    });

    wm.present_local({
        title: 'Create Invite',
        width: 420,
        body,
        actions: [
            {
                label: 'Close',
                style: 'default',
                closeWindow: true,
                on_click: () => {
                    unsub();
                },
            },
            {
                label: 'Generate Invite',
                style: 'suggested',
                closeWindow: false,
                on_click: () => {
                    if (select.value) {
                        client.send.invite(select.value);
                    }
                },
            },
        ],
    });
}

type UserGroupModalRefKey = 'prompt' | 'group-select';

export function open_set_user_group_modal(
    wm: WindowManager,
    conn_id: string,
    user_name: string,
    groups: string[],
    on_apply: (group_name: string) => void,
): void {
    const { root: body, refs } = hydrate_template<UserGroupModalRefKey>(template_user_group, {
        client: conn_id,
    });
    const select = refs['group-select'] as HTMLSelectElement;
    refs.prompt.textContent = `Assign group for ${user_name}:`;

    for (const g of groups) {
        const opt = document.createElement('option');
        opt.value = g;
        opt.textContent = g;
        select.appendChild(opt);
    }

    wm.present_local({
        title: 'Set User Group',
        width: 400,
        body,
        actions: [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
            {
                label: 'Apply',
                style: 'suggested',
                closeWindow: true,
                on_click: () => {
                    if (select.value) {
                        on_apply(select.value);
                    }
                },
            },
        ],
    });
}
