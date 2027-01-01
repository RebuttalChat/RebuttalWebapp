import type { v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template from '../../templates/client.html';
import type { AppEngine } from '../app/types';
import { ServerState, type ClientEngine } from '../client/types';
import type { VoiceEngine } from '../voice/types';
import { hydrate_template } from './dom';
import type { MountedClientSlot } from './app_shell';

export interface ClientShellDeps {
    app: AppEngine;
    client: ClientEngine;
    voice: VoiceEngine;
    host: HTMLElement;
    server_pane: HTMLElement;
    parse_motd?: (raw: string) => string;
}

type ClientRefKey =
    | 'client-view'
    | 'popup-blur'
    | 'popup-container'
    | 'popup-close'
    | 'signup-view'
    | 'signup-go-login'
    | 'signup-form'
    | 'signup-img'
    | 'signup-desc'
    | 'signup-name'
    | 'signup-friendly-name'
    | 'signup-pass'
    | 'signup-pass2'
    | 'signup-reply'
    | 'signup-disconnected'
    | 'login-view'
    | 'login-go-signup'
    | 'login-form'
    | 'login-img'
    | 'login-desc'
    | 'login-name'
    | 'login-pass'
    | 'login-2fa-label'
    | 'login-2fa-code'
    | 'login-reply'
    | 'login-disconnected'
    | 'core-view'
    | 'drawer-backdrop'
    | 'room-drawer'
    | 'room-list'
    | 'room-drawer-toggle'
    | 'mid-view'
    | 'voice-view'
    | 'stage-controls-bar'
    | 'stage-action-btn'
    | 'stage-raised-list'
    | 'announcement-view'
    | 'stage-audience-bar'
    | 'stage-text-pane'
    | 'text-view'
    | 'chat-scroller'
    | 'stage-input-pane'
    | 'user-drawer'
    | 'user-drawer-toggle'
    | 'user-list';

export function mount_client_shell(deps: ClientShellDeps): MountedClientSlot {
    const theme = deps.app.get_settings().theme;
    const { root, refs } = hydrate_template<ClientRefKey>(client_template, {
        client: deps.client.profile_id,
        theme,
    });

    deps.host.appendChild(root);

    // Server icon tab in left sidebar
    const icon = document.createElement('img');
    icon.className = 'servericon';
    icon.src = deps.client.get_server_image() || 'img/logo.svg';
    icon.title = deps.client.get_server_name() || deps.client.hostname.host;
    icon.onclick = () => {
        void deps.app.dispatch({ type: 'APP_SET_ACTIVE_CLIENT', profile_id: deps.client.profile_id });
    };
    deps.server_pane.appendChild(icon);

    const popup_blur = refs['popup-blur'];
    const login_view = refs['login-view'];
    const signup_view = refs['signup-view'];
    const core_view = refs['core-view'];
    const mid_view = refs['mid-view'];
    const voice_view = refs['voice-view'];
    const stage_controls_bar = refs['stage-controls-bar'];
    const announcement_view = refs['announcement-view'];
    const stage_audience_bar = refs['stage-audience-bar'];
    const stage_text_pane = refs['stage-text-pane'];
    const stage_input_pane = refs['stage-input-pane'];

    const login_form = refs['login-form'] as HTMLFormElement;
    const login_img = refs['login-img'] as HTMLImageElement;
    const login_desc = refs['login-desc'];
    const login_name = refs['login-name'] as HTMLInputElement;
    const login_pass = refs['login-pass'] as HTMLInputElement;
    const login_2fa_label = refs['login-2fa-label'];
    const login_2fa_code = refs['login-2fa-code'] as HTMLInputElement;
    const login_reply = refs['login-reply'];
    const login_disconnected = refs['login-disconnected'];

    const signup_form = refs['signup-form'] as HTMLFormElement;
    const signup_img = refs['signup-img'] as HTMLImageElement;
    const signup_desc = refs['signup-desc'];
    const signup_name = refs['signup-name'] as HTMLInputElement;
    const signup_friendly = refs['signup-friendly-name'] as HTMLInputElement;
    const signup_pass = refs['signup-pass'] as HTMLInputElement;
    const signup_pass2 = refs['signup-pass2'] as HTMLInputElement;
    const signup_reply = refs['signup-reply'];
    const signup_disconnected = refs['signup-disconnected'];

    const room_drawer = refs['room-drawer'];
    const user_drawer = refs['user-drawer'];
    const drawer_backdrop = refs['drawer-backdrop'];

    let auth_mode: 'login' | 'signup' = 'login';

    const sync_auth_visibility = (state: ServerState, error?: string): void => {
        const is_connected = state === ServerState.CONNECTED;
        const is_disconnected = state === ServerState.DISCONNECTED || state === ServerState.ERROR;

        core_view.style.display = is_connected ? '' : 'none';
        login_view.style.display = !is_connected && auth_mode === 'login' ? '' : 'none';
        signup_view.style.display = !is_connected && auth_mode === 'signup' ? '' : 'none';

        login_disconnected.style.display = is_disconnected ? '' : 'none';
        signup_disconnected.style.display = is_disconnected ? '' : 'none';

        if (error) {
            login_reply.textContent = error;
            signup_reply.textContent = error;
        }
    };

    const sync_server_meta = (): void => {
        const name = deps.client.get_server_name() || deps.client.hostname.host;
        const img = deps.client.get_server_image() || 'img/logo.svg';
        const motd = deps.client.get_server_motd();
        const parsed_motd = deps.parse_motd ? deps.parse_motd(motd) : motd;

        icon.src = img;
        icon.title = name;
        login_img.src = img;
        signup_img.src = img;
        if (deps.parse_motd) {
            login_desc.innerHTML = parsed_motd;
            signup_desc.innerHTML = parsed_motd;
        } else {
            login_desc.textContent = parsed_motd;
            signup_desc.textContent = parsed_motd;
        }
    };

    const sync_room_layout = (room: v1_shared_room | null): void => {
        const room_type = room?.type ?? 'text';
        const is_stage = room_type === 'stage';
        const is_voice = room_type === 'voice';
        const is_announcement = room_type === 'announcement';
        const is_text = room_type === 'text';

        mid_view.classList.toggle('stage-layout', is_stage);
        voice_view.style.display = is_voice || is_stage ? '' : 'none';
        announcement_view.style.display = is_announcement ? '' : 'none';
        stage_text_pane.style.display = is_text || is_stage ? '' : 'none';
        stage_input_pane.style.display = is_text || is_stage ? '' : 'none';

        if (!is_stage) {
            stage_controls_bar.style.display = 'none';
            stage_audience_bar.style.display = 'none';
        }
    };

    const close_drawers = (): void => {
        room_drawer.classList.remove('open');
        user_drawer.classList.remove('open');
        drawer_backdrop.classList.remove('visible');
    };

    // Initial visibility
    popup_blur.style.display = 'none';
    login_2fa_label.style.display = 'none';
    login_2fa_code.style.display = 'none';
    sync_server_meta();
    sync_auth_visibility(deps.client.get_state());
    sync_room_layout(deps.client.get_current_view());

    refs['login-go-signup'].onclick = () => {
        auth_mode = 'signup';
        sync_auth_visibility(deps.client.get_state());
    };
    refs['signup-go-login'].onclick = () => {
        auth_mode = 'login';
        sync_auth_visibility(deps.client.get_state());
    };
    refs['popup-close'].onclick = () => {
        popup_blur.style.display = 'none';
    };

    login_form.onsubmit = (e: Event) => {
        e.preventDefault();
        login_reply.textContent = '';
        if (login_2fa_code.style.display !== 'none' && login_2fa_code.value.trim().length > 0) {
            void deps.client.dispatch({
                type: 'CLIENT_LOGIN_2FA',
                code: login_2fa_code.value.trim(),
            });
            return;
        }
        void deps.client.dispatch({
            type: 'CLIENT_LOGIN',
            username: login_name.value.trim(),
            password: login_pass.value,
        });
    };

    signup_form.onsubmit = (e: Event) => {
        e.preventDefault();
        signup_reply.textContent = '';
        if (signup_pass.value !== signup_pass2.value) {
            signup_reply.textContent = 'Passwords do not match';
            return;
        }
        void deps.client.dispatch({
            type: 'CLIENT_SIGNUP',
            invite: '',
            friendly_name: signup_friendly.value.trim(),
            username: signup_name.value.trim(),
            password: signup_pass.value,
        });
    };

    refs['room-drawer-toggle'].onclick = () => {
        const opening = !room_drawer.classList.contains('open');
        close_drawers();
        if (opening) {
            room_drawer.classList.add('open');
            drawer_backdrop.classList.add('visible');
        }
    };
    refs['user-drawer-toggle'].onclick = () => {
        const opening = !user_drawer.classList.contains('open');
        close_drawers();
        if (opening) {
            user_drawer.classList.add('open');
            drawer_backdrop.classList.add('visible');
        }
    };
    drawer_backdrop.onclick = close_drawers;

    // Subscribe to ClientEngine events -> DOM updates
    const unsubs = [
        deps.client.on('client:state_changed', ({ state, error }) => {
            sync_auth_visibility(state, error);
        }),
        deps.client.on('client:auth_challenge', ({ kind }) => {
            if (kind === 'two_factor') {
                login_2fa_label.style.display = '';
                login_2fa_code.style.display = '';
                login_2fa_code.focus();
            }
        }),
        deps.client.on('client:server_meta_changed', () => {
            sync_server_meta();
        }),
        deps.client.on('client:view_changed', ({ room }) => {
            close_drawers();
            sync_room_layout(room);
        }),
        deps.client.on('client:error', ({ message }) => {
            login_reply.textContent = message;
            signup_reply.textContent = message;
        }),
    ];
    return {
        root,
        icon,
        dispose: () => {
            for (const unsub of unsubs) {
                unsub();
            }
        },
    };
}

