import type { UserUUID, v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_user_selector from '../../templates/client-user-selector.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import type { VoiceEngine } from '../voice/types';
import { hydrate_template } from './dom';

export interface UserListViewDeps {
    app: AppEngine;
    client: ClientEngine;
    voice: VoiceEngine;
    user_list_container: HTMLElement;
    add_user_btn: HTMLButtonElement;
    on_open_invite_user?: () => void;
    on_user_context_menu?: (e: MouseEvent, user: v1_shared_user) => void;
}

export interface UserListView {
    dispose(): void;
}

export function mount_user_list_view(deps: UserListViewDeps): UserListView {
    const row_nodes = new Map<UserUUID, HTMLElement>();

    const sync_add_button = (): void => {
        deps.add_user_btn.style.display = deps.client.has_permission('inviteUser') ? '' : 'none';
    };

    const sync_talking_states = (): void => {
        const session = deps.voice.get_session();
        const is_active_voice_client = session?.profile_id === deps.client.profile_id;

        for (const user of deps.client.get_users()) {
            const row = row_nodes.get(user.id);
            if (!row) {
                continue;
            }
            const talking =
                is_active_voice_client &&
                user.peers.some((pid) => Boolean(deps.voice.get_peer(pid)?.device_state.talking));
            row.classList.toggle('usertalking', talking);
        }
    };

    const render = (): void => {
        const users = deps.client.get_users();
        const visible_users = users.filter((u) => !u.hidden);
        const valid_ids = new Set(visible_users.map((u) => u.id));

        for (const [id, el] of [...row_nodes.entries()]) {
            if (!valid_ids.has(id)) {
                el.remove();
                row_nodes.delete(id);
            }
        }

        const theme = deps.app.get_settings().theme;

        for (const user of visible_users) {
            let row = row_nodes.get(user.id);
            if (!row) {
                const hydrated = hydrate_template(client_template_user_selector, {
                    client: deps.client.profile_id,
                    userid: user.id,
                    username: user.name,
                    theme,
                });
                row = hydrated.root;
                row_nodes.set(user.id, row);
            }

            row.classList.toggle('useronline', Boolean(user.status));
            row.classList.toggle('usermuted', Boolean(user.suppress));

            const name_el = row.getElementsByClassName('user-selector-text')[0] as HTMLElement | undefined;
            if (name_el) {
                name_el.textContent = user.name;
            }

            const img_el = row.getElementsByClassName('user-selector-image')[0] as HTMLImageElement | undefined;
            if (img_el) {
                if (user.avatar) {
                    img_el.src = user.avatar;
                    delete img_el.dataset.src;
                } else {
                    img_el.src = `img/${theme}/avatar.svg`;
                    img_el.dataset.src = 'avatar.svg';
                }
            }

            row.oncontextmenu = (e: MouseEvent) => {
                deps.on_user_context_menu?.(e, user);
            };

            if (row.parentElement !== deps.user_list_container) {
                deps.user_list_container.appendChild(row);
            }
        }

        sync_talking_states();
    };

    deps.add_user_btn.onclick = () => {
        deps.on_open_invite_user?.();
    };

    const unsubs = [
        deps.client.on('client:users_updated', () => render()),
        deps.client.on('client:server_mute_changed', ({ user_id, muted }) => {
            row_nodes.get(user_id)?.classList.toggle('usermuted', muted);
        }),
        deps.client.on('client:permissions_changed', () => sync_add_button()),
        deps.voice.on('voice:remote_device_changed', ({ profile_id }) => {
            if (profile_id === deps.client.profile_id) {
                sync_talking_states();
            }
        }),
        deps.voice.on('voice:session_changed', () => sync_talking_states()),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (changed_keys.includes('theme')) {
                render();
            }
        }),
    ];

    sync_add_button();
    render();

    return {
        dispose: () => {
            for (const unsub of unsubs) {
                unsub();
            }
            row_nodes.clear();
        },
    };
}
