import type { PeerUUID, v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_stage_audience from '../../templates/client-stage-audience.html';
import client_stage_raise from '../../templates/client-stage-raise.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import { hydrate_template, type HydratedTemplate } from './dom';

export interface StageViewDeps {
    app: AppEngine;
    client: ClientEngine;
    controls_bar: HTMLElement;
    action_btn: HTMLButtonElement;
    raised_list: HTMLElement;
    audience_bar: HTMLElement;
    on_user_context_menu?: (e: MouseEvent, user: v1_shared_user) => void;
}

export interface StageView {
    dispose(): void;
}

type AudienceRefKey = 'avatar' | 'name';

export function mount_stage_view(deps: StageViewDeps): StageView {
    const raise_chips = new Map<PeerUUID, HTMLButtonElement>();
    const audience_badges = new Map<PeerUUID, HydratedTemplate<AudienceRefKey>>();

    const hide_all = (): void => {
        deps.controls_bar.style.display = 'none';
        deps.audience_bar.style.display = 'none';
    };

    const render = (): void => {
        const view = deps.client.get_current_view();
        const active_voice = deps.client.get_current_voice_room();
        if (!view || view.type !== 'stage' || !active_voice || active_voice.id !== view.id) {
            hide_all();
            return;
        }

        const focused_set = new Set(view.focused);
        const raised_set = new Set(view.raised);
        const audience_peers = view.peers.filter((pid) => !focused_set.has(pid));
        const my_peer_id = deps.client.get_self_peer_id();
        const am_i_speaker = Boolean(my_peer_id && focused_set.has(my_peer_id));
        const am_i_raised = Boolean(my_peer_id && raised_set.has(my_peer_id));
        const can_manage = deps.client.has_permission('manageStage');

        if (my_peer_id) {
            deps.action_btn.style.display = '';
            if (am_i_speaker) {
                deps.action_btn.textContent = 'Step Down to Audience';
                deps.action_btn.onclick = () => {
                    void deps.client.dispatch({
                        type: 'CLIENT_STAGE_SET_SPEAKER',
                        peer_id: my_peer_id,
                        focused: false,
                    });
                };
            } else if (can_manage) {
                deps.action_btn.textContent = focused_set.size === 0 ? 'Go Live' : 'Join';
                deps.action_btn.onclick = () => {
                    void deps.client.dispatch({
                        type: 'CLIENT_STAGE_SET_SPEAKER',
                        peer_id: my_peer_id,
                        focused: true,
                    });
                };
            } else {
                deps.action_btn.textContent = am_i_raised ? 'Lower Hand' : 'Raise Hand';
                deps.action_btn.onclick = () => {
                    void deps.client.dispatch({
                        type: 'CLIENT_STAGE_RAISE',
                        raised: !am_i_raised,
                    });
                };
            }
        } else {
            deps.action_btn.style.display = 'none';
            deps.action_btn.onclick = null;
        }

        for (const [pid, chip] of [...raise_chips.entries()]) {
            if (!can_manage || !raised_set.has(pid)) {
                chip.remove();
                raise_chips.delete(pid);
            }
        }

        if (can_manage && view.raised.length > 0) {
            deps.raised_list.style.display = 'flex';
            for (const raised_peer of view.raised) {
                const u = deps.client.get_user_by_peer_id(raised_peer);
                let chip = raise_chips.get(raised_peer);
                if (!chip) {
                    const hydrated = hydrate_template(client_stage_raise, {
                        client: deps.client.profile_id,
                        peerid: raised_peer,
                    });
                    chip = hydrated.root as HTMLButtonElement;
                    raise_chips.set(raised_peer, chip);
                }
                chip.textContent = `Platform ${u ? u.name : raised_peer.slice(0, 8)}`;
                chip.onclick = () => {
                    void deps.client.dispatch({
                        type: 'CLIENT_STAGE_SET_SPEAKER',
                        peer_id: raised_peer,
                        focused: true,
                    });
                };
                deps.raised_list.appendChild(chip);
            }
        } else {
            deps.raised_list.style.display = 'none';
        }

        deps.controls_bar.style.display =
            Boolean(my_peer_id) || (can_manage && view.raised.length > 0) ? 'flex' : 'none';

        const audience_set = new Set(audience_peers);
        for (const [pid, badge] of [...audience_badges.entries()]) {
            if (!audience_set.has(pid)) {
                badge.root.remove();
                audience_badges.delete(pid);
            }
        }

        for (const pid of audience_peers) {
            const u = deps.client.get_user_by_peer_id(pid);
            const userid = u?.id ?? pid;
            let badge = audience_badges.get(pid);
            if (!badge) {
                badge = hydrate_template<AudienceRefKey>(client_stage_audience, {
                    client: deps.client.profile_id,
                    userid,
                });
                audience_badges.set(pid, badge);
            }

            badge.root.classList.toggle('stage-audience-member-raised', raised_set.has(pid));
            const avatar = badge.refs.avatar as HTMLImageElement | undefined;
            if (avatar) {
                const av = deps.client.get_user_avatar(u?.id ?? null);
                avatar.src = av.src;
                if (av.is_fallback) {
                    avatar.dataset.src = 'avatar.svg';
                } else {
                    delete avatar.dataset.src;
                }
            }
            if (badge.refs.name) {
                badge.refs.name.textContent = u?.name || pid.slice(0, 8);
            }
            badge.root.oncontextmenu = (e: MouseEvent) => {
                if (u) {
                    deps.on_user_context_menu?.(e, u);
                }
            };
            deps.audience_bar.appendChild(badge.root);
        }

        deps.audience_bar.style.display = audience_peers.length > 0 ? 'flex' : 'none';
    };

    const unsubs = [
        deps.client.on('client:view_changed', () => render()),
        deps.client.on('client:voice_room_changed', () => render()),
        deps.client.on('client:stage_updated', () => render()),
        deps.client.on('client:rooms_updated', () => render()),
        deps.client.on('client:users_updated', () => render()),
        deps.client.on('client:user_avatar_changed', ({ user_id, src, is_fallback }) => {
            const u = deps.client.get_user_by_id(user_id);
            if (!u) return;
            for (const pid of u.peers) {
                const avatar = audience_badges.get(pid)?.refs.avatar as HTMLImageElement | undefined;
                if (avatar) {
                    avatar.src = src;
                    if (is_fallback) {
                        avatar.dataset.src = 'avatar.svg';
                    } else {
                        delete avatar.dataset.src;
                    }
                }
            }
        }),
        deps.client.on('client:permissions_changed', () => render()),

    ];

    render();

    return {
        dispose: () => {
            for (const unsub of unsubs) {
                unsub();
            }
            raise_chips.clear();
            audience_badges.clear();
        },
    };
}
