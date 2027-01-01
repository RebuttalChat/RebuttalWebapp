import type { v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_user_selector from '../../templates/client-user-selector.html';
import { resolve_theme_variant } from '../app/app_engine';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import type { VoiceEngine } from '../voice/types';
import { hydrate_template, type CollectionSlot, type HydratedTemplate } from './dom';

export interface UserListViewDeps {
    app: AppEngine;
    client: ClientEngine;
    voice: VoiceEngine;
    users_collection: CollectionSlot<v1_shared_user, HydratedTemplate<UserRowRefKey>>;
    add_user_btn: HTMLButtonElement;
    on_open_invite_user?: () => void;
    on_user_context_menu?: (e: MouseEvent, user: v1_shared_user) => void;
}

export interface UserListView {
    dispose(): void;
}

type UserRowRefKey = 'avatar' | 'name';

export function mount_user_list_view(deps: UserListViewDeps): UserListView {
    const sync_add_button = (): void => {
        deps.add_user_btn.style.display = deps.client.has_permission('inviteUser') ? '' : 'none';
    };

    const sync_talking_states = (): void => {
        const session = deps.voice.get_session();
        const is_active_voice_client = session?.profile_id === deps.client.profile_id;

        for (const user of deps.client.get_users()) {
            const handle = deps.users_collection.get(user.id);
            if (!handle) {
                continue;
            }
            const talking =
                is_active_voice_client &&
                user.peers.some((pid) => Boolean(deps.voice.get_peer(pid)?.device_state.talking));
            handle.root.classList.toggle('usertalking', talking);
        }
    };

    const render = (): void => {
        const settings = deps.app.get_settings();
        const theme = resolve_theme_variant(settings.theme, settings.theme_mode);
        const visible_users = deps.client.get_users().filter((u) => !u.hidden);

        deps.users_collection.sync(
            visible_users,
            (user) => user.id,
            (user) => {
                const hydrated = hydrate_template<UserRowRefKey>(client_template_user_selector, {
                    client: deps.client.profile_id,
                    userid: user.id,
                    username: user.name,
                    theme,
                });
                return { root: hydrated.root, state: hydrated };
            },
            ({ root, refs }, user) => {
                root.classList.toggle('useronline', Boolean(user.status));
                root.classList.toggle('usermuted', Boolean(user.suppress));
                refs.name.textContent = user.name;

                const img_el = refs.avatar as HTMLImageElement;
                const av = deps.client.get_user_avatar(user.id);
                img_el.src = av.src;
                if (av.is_fallback) {
                    img_el.dataset.src = 'avatar.svg';
                } else {
                    delete img_el.dataset.src;
                }

                root.oncontextmenu = (e: MouseEvent) => {
                    deps.on_user_context_menu?.(e, user);
                };
            },
            { animate: true },
        );

        sync_talking_states();
    };

    deps.add_user_btn.onclick = () => {
        deps.on_open_invite_user?.();
    };

    const unsubs = [
        deps.client.on('client:users_updated', () => render()),
        deps.client.on('client:user_avatar_changed', ({ user_id, src, is_fallback }) => {
            const handle = deps.users_collection.get(user_id);
            if (!handle) return;
            const img_el = handle.refs.avatar as HTMLImageElement;
            img_el.src = src;
            if (is_fallback) {
                img_el.dataset.src = 'avatar.svg';
            } else {
                delete img_el.dataset.src;
            }
        }),
        deps.client.on('client:server_mute_changed', ({ user_id, muted }) => {
            deps.users_collection.get(user_id)?.root.classList.toggle('usermuted', muted);
        }),
        deps.client.on('client:permissions_changed', () => sync_add_button()),
        deps.voice.on('voice:remote_device_changed', ({ profile_id }) => {
            if (profile_id === deps.client.profile_id) {
                sync_talking_states();
            }
        }),
        deps.voice.on('voice:session_changed', () => sync_talking_states()),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (changed_keys.includes('theme') || changed_keys.includes('theme_mode')) {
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
            deps.users_collection.clear();
        },
    };
}
