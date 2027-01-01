// Instance of types.ts RebuttalClient
import { create_sender } from './sender';
import {
    ServerState,
    type RebuttalClientInternal,
    type RebuttalApp,
    type ClientCredentials,
} from './types.ts';
import client_template from '../templates/client.html';

import * as tf from '@tensorflow/tfjs';
import type { ConnUUID } from 'rebuttal-protocol/iface/v0/shared.iface';
import { detect_device_descriptor, load_or_create_conn_uuid } from './client_helpers.ts';
import { show_sign_up } from './client-legacy/show_sign_up.ts';
import { show_app } from './client-legacy/show_app.ts';
import { show_login } from './client-legacy/show_login.ts';
import { show_login_two_factor } from './client-legacy/show_login_two_factor.ts';
import { clear_errors } from './client-legacy/clear_errors.ts';
import { add_error } from './client-legacy/add_error.ts';
import { set_user_uuid } from './client-legacy/set_user_uuid.ts';
import { set_user_list } from './client-legacy/set_user_list.ts';
import { get_app } from './client-legacy/get_app.ts';
import { send_message } from './client-legacy/send_message.ts';
import { send_voice_note } from './client-legacy/send_voice_note.ts';
import { cancel_voice_note } from './client-legacy/cancel_voice_note.ts';
import { render_reply_queue } from './client-legacy/render_reply_queue.ts';
import { render_upload_queue } from './client-legacy/render_upload_queue.ts';
import { sync_video_role } from './client-legacy/sync_video_role.ts';
import { replace_peer_media } from './client-legacy/replace_peer_media.ts';
import { upload_file } from './client-legacy/upload_file.ts';
import { update_remote_device_state } from './client-legacy/update_remote_device_state.ts';
import { cleanup_stream } from './client-legacy/cleanup_stream.ts';
import { replace_all_peer_media } from './client-legacy/replace_all_peer_media.ts';
import { set_current_view } from './client-legacy/set_current_view.ts';
import { populate_room } from './client-legacy/populate_room.ts';
import { populate_room_list } from './client-legacy/populate_room_list.ts';
import { populate_voice_lobby } from './client-legacy/populate_voice_lobby.ts';
import { ensure_impolite_video_transceiver } from './client-legacy/ensure_impolite_video_transceiver.ts';
import { update_device_state } from './client-legacy/update_device_state.ts';
import { restart_stream } from './client-legacy/restart_stream.ts';
import { get_local_video_roles_by_mid } from './client-legacy/get_local_video_roles_by_mid.ts';
import { close_connections } from './client-legacy/close_connections.ts';
import { set_current_voice_room } from './client-legacy/set_current_voice_room.ts';
import { update_pending_indicator } from './client-legacy/update_pending_indicator.ts';
import { get_highest_visible_idx } from './client-legacy/get_highest_visible_index.ts';
import { flush_seen_for_current_view } from './client-legacy/flush_seen_for_current_view.ts';
import { get_room_display_name } from './client-legacy/get_room_display_name.ts';
import { open_or_create_dm } from './client-legacy/open_or_create_dm.ts';
import { toggle_user_drawer } from './client-legacy/toggle_user_drawer.ts';
import { toggle_room_drawer } from './client-legacy/toggle_room_drawer.ts';
import { get_earliest_text_segment } from './client-legacy/get_earliest_text_segment.ts';
import { update_connection_overlay } from './client-legacy/update_connection_overlay.ts';
import { start_call } from './client-legacy/start_call.ts';
import { get_user_by_peer_id } from './client-legacy/get_user_by_peer_id.ts';
import { get_user_by_uuid } from './client-legacy/get_user_by_uuid.ts';
import { get_user_name } from './client-legacy/get_user_name.ts';
import { peer_is_me } from './client-legacy/peer_is_me.ts';
import { user_is_me } from './client-legacy/user_is_me.ts';
import { popup_change_message } from './client-legacy/popup_change_message.ts';
import { on_message_react } from './client-legacy/on_message_react.ts';
import { on_update_seen } from './client-legacy/on_update_seen.ts';
import { close_drawers } from './client-legacy/close_drawers.ts';
import { set_watching_me } from './client-legacy/set_watching_me.ts';
import { set_watching } from './client-legacy/set_watching.ts';
import { update_autocomplete } from './client-legacy/update_autocomplete.ts';
import { autocomplete } from './client-legacy/autocomplete.ts';
import { load_more_text as load_more_text_fn } from './client-legacy/load_more_text.ts';
import { find_cached_message } from './client-legacy/find_cached_message.ts';
import { add_reply_reference } from './client-legacy/add_reply_reference.ts';
import { remove_reply_reference } from './client-legacy/remove_reply_reference.ts';
import { set_two_factor_enabled } from './client-legacy/set_two_factor_auth.ts';
import { on_two_factor_setup_challenge } from './client-legacy/on_two_factor_setup_challenge.ts';
import { set_devices } from './client-legacy/set_devices.ts';
import { set_uploads } from './client-legacy/set_uploads.ts';
import { rotate_session_conn_uuid } from './client-legacy/rotate_session_conn_uuid.ts';
import { set_following_bottom } from './client-legacy/set_following_bottom.ts';
import { connect } from './client-legacy/connect.ts';
import { set_server_config } from './client-legacy/set_server_config.ts';
import { get_context_menu_permissions } from './client-legacy/get_context_menu_permissions.ts';
import { update_perms } from './client-legacy/update_perms.ts';
import { set_server_groups } from './client-legacy/set_server_groups.ts';
import { get_room } from './client-legacy/get_room.ts';
import { set_room_list } from './client-legacy/set_room_list.ts';
import { get_current_view } from './client-legacy/get_current_view.ts';
import { get_current_voice_room } from './client-legacy/get_current_voice_room.ts';
import { hide_popups } from './client-legacy/hide_popups.ts';
import { get_users_by_partial_name } from './client-legacy/get_users_by_partial_name.ts';
import { get_live_stream } from './client-legacy/get_live_stream.ts';
import { get_webcam_stream } from './client-legacy/get_webcam_stream.ts';
import { on_message_receipt } from './client-legacy/on_message_receipt.ts';
import { on_private_room_receipt } from './client-legacy/on_private_room_receipt.ts';
import { on_invite_code } from './client-legacy/on_invite_code.ts';
import { close_custom_window } from './client-legacy/close_custom_window.ts';
import { reconstitute } from './client-legacy/reconstitute.ts';
import { get_or_reconstitute } from './client-legacy/get_or_reconstitute.ts';
import { show_custom_window } from './client-legacy/show_custom_window.ts';
import { has_perm } from './client-legacy/has_perm.ts';
import { get_state } from './client-legacy/get_state.ts';
import { set_server_image } from './client-legacy/set_server_image.ts';
import { set_server_motd } from './set_server_motd.ts';
import { get_server_image } from './client-legacy/get_server_image.ts';
import { get_window_manager } from './client-legacy/get_window_manager.ts';
import { hang_up } from './client-legacy/hang_up.ts';
import { on_private_room_overview } from './client-legacy/on_private_room_overview.ts';
import { is_in_voice_room } from './client-legacy/is_in_voice_room.ts';
import { get_peer_id } from './client-legacy/get_peer_id.ts';
import { set_peer_id } from './client-legacy/set_peer_id.ts';
import { get_peer_connection } from './client-legacy/get_peer_connection.ts';
import { set_user_permissions } from './client-legacy/set_user_permissions.ts';
import { am_i_watching } from './client-legacy/am_i_watching.ts';
import { is_portrait_aspect } from './client-legacy/is_portrait_aspect.ts';
import { get_current_view_uuid } from './client-legacy/get_current_view_uuid.ts';
import { get_user_list } from './client-legacy/get_user_list.ts';
import { get_room_list } from './client-legacy/get_room_list.ts';
import { get_server_groups } from './client-legacy/get_server_groups.ts';
import { get_server_name } from './client-legacy/get_server_name.ts';
import { set_server_name } from './client-legacy/set_server_name.ts';
import { get_server_url } from './client-legacy/get_server_url.ts';
import { get_session_conn_uuid } from './client-legacy/get_session_conn_uuid.ts';
import { get_device_descriptor } from './client-legacy/get_device_descriptor.ts';
import { get_two_factor_enabled } from './client-legacy/get_two_factor_enabled.ts';
import { get_devices } from './client-legacy/get_device.ts';
import { get_uploads } from './client-legacy/get_uploads.ts';
import { get_login } from './client-legacy/get_login.ts';
import { get_user_uuid } from './client-legacy/get_user_uuid.ts';
import { get_user_permissions } from './client-legacy/get_user_permissions.ts';
import { get_server_motd } from './client-legacy/get_server_motd.ts';
import { update_room_message_segment } from './client-legacy/update_room_message_segment.ts';
import { get_server_config } from './client-legacy/get_server_config.ts';
import { set_context_menus } from './client-legacy/set_context_menus.ts';
import { get_connection_id } from './client-legacy/get_connection_id.ts';
import { create_peer_connection } from './client-legacy/create_peer_connection.ts';
import { populate_room_video } from './client-legacy/populate_room_video.ts';
import { populate_user_list } from './client-legacy/populate_user_list.ts';
import { jump_to_message } from './client-legacy/jump_to_message.ts';
import { is_watching_me } from './client-legacy/is_watching_me.ts';
import { begin_voice_note } from './client-legacy/begin_voice_note.ts';
import { perform_body_pix } from './client-legacy/perform_body_pix.ts';
import { request_missing_segment } from './client-legacy/request_missing_segment.ts';
import { highlight_target } from './client-legacy/highlight_target.ts';
import { init } from './client-legacy/init.ts';
import { get_or_create_peer } from './client-legacy/get_or_create_peer.ts';
import { get_or_create_room } from './client-legacy/get_or_create_room.ts';
import { sync_sfu_upstream_media, handle_sfu_upstream_packet } from './client-legacy/sfu_upstream.ts';
console.log('Using TensorFlow backend: ', tf.getBackend());
export function create_client(connection_id: ConnUUID, app: RebuttalApp, hostname: URL, credentials: ClientCredentials) {
    const initial_conn_uuid = load_or_create_conn_uuid(hostname.origin, credentials.conn_uuid);
    const initial_device = credentials.device ?? detect_device_descriptor(app.is_running_in_electron());
    // Create room HTML.
    const app_window = document.getElementById("appWindow");
    const client_html = app.reconstitute(client_template, { client: connection_id })
    if (app_window != null) {
        app_window.appendChild(client_html);
    }

    const login_go_signup = <HTMLSpanElement>document.getElementById(connection_id + "-login-go-signup");
    const login_form = <HTMLFormElement>document.getElementById(connection_id + "-login-form");
    const login_view = <HTMLDivElement>document.getElementById(connection_id + "-login-view");
    const login_desc = <HTMLParagraphElement>document.getElementById(connection_id + "-login-desc");
    const login_name = <HTMLInputElement>document.getElementById(connection_id + "-login-name");
    const login_password = <HTMLInputElement>document.getElementById(connection_id + "-login-pass");
    const login_image = <HTMLImageElement>document.getElementById(connection_id + "-login-img");
    const login_reply = <HTMLParagraphElement>document.getElementById(connection_id + "-login-reply");
    const login_disconnected = <HTMLImageElement>document.getElementById(connection_id + "-login-disconnected");
    const login_twofa = <HTMLInputElement>document.getElementById(connection_id + "-login-2fa-code");
    const login_twofa_label = <HTMLLabelElement>document.getElementById(connection_id + "-login-2fa-label");

    const signup_go_login = <HTMLSpanElement>document.getElementById(connection_id + "-signup-go-login");
    const signup_view = <HTMLDivElement>document.getElementById(connection_id + "-signup-view");
    const signup_form = <HTMLFormElement>document.getElementById(connection_id + "-signup-form");
    const signup_image = <HTMLImageElement>document.getElementById(connection_id + "-signup-img");
    const signup_desc = <HTMLParagraphElement>document.getElementById(connection_id + "-signup-desc");
    const signup_friendly_name = <HTMLInputElement>document.getElementById(connection_id + "-signup-friendly-name");
    const signup_name = <HTMLInputElement>document.getElementById(connection_id + "-signup-name");
    const signup_pass1 = <HTMLInputElement>document.getElementById(connection_id + "-signup-pass");
    const signup_pass2 = <HTMLInputElement>document.getElementById(connection_id + "-signup-pass2");
    const signup_reply = <HTMLParagraphElement>document.getElementById(connection_id + "-signup-reply");
    const signup_disconnected = <HTMLImageElement>document.getElementById(connection_id + "-signup-disconnected");

    const room_list = <HTMLDivElement>document.getElementById(connection_id + "-room-list");
    const user_list = <HTMLDivElement>document.getElementById(connection_id + "-user-list");
    const core_view = <HTMLDivElement>document.getElementById(connection_id + "-core-view");
    const announcement_view = <HTMLDivElement>document.getElementById(connection_id + "-announcement-view");
    const mid_view = <HTMLDivElement>document.getElementById(connection_id + "-mid-view");
    const stage_text_pane = <HTMLDivElement>document.getElementById(connection_id + "-stage-text-pane");
    const stage_audience_bar = <HTMLDivElement>document.getElementById(connection_id + "-stage-audience-bar");
    const text_view = <HTMLDivElement>document.getElementById(connection_id + "-text-view");
    const text_chat_scroller = <HTMLDivElement>document.getElementById(connection_id + "-chat-scroller");
    const scroll_bottom_btn = <HTMLButtonElement>document.getElementById(connection_id + "-scroll-bottom-btn");
    const text_input = <HTMLInputElement>document.getElementById(connection_id + "-text-input");
    const text_input_form = <HTMLFormElement>document.getElementById(connection_id + "-text-input-form");
    const text_send_btn = <HTMLInputElement>document.getElementById(connection_id + "-text-send-btn");
    const pending_spinner = <HTMLSpanElement>document.getElementById(connection_id + "-pending-spinner");
    const voice_record_btn = <HTMLButtonElement>document.getElementById(connection_id + "-voice-record-btn");
    const voice_record_bar = <HTMLDivElement>document.getElementById(connection_id + "-voice-record-bar");
    const voice_record_cancel = <HTMLButtonElement>document.getElementById(connection_id + "-voice-record-cancel");
    const voice_record_timer = <HTMLSpanElement>document.getElementById(connection_id + "-voice-record-timer");
    const text_drag_and_drop_outer = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop-outer");
    const text_drag_and_drop = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop");
    const text_drag_and_drop_cancel = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop-cancel");
    const reply_queue = <HTMLDivElement>document.getElementById(connection_id + "-reply-queue");
    const text_auto_complete = <HTMLDivElement>document.getElementById(connection_id + "-autocomplete");
    const load_more_text = <HTMLDivElement>document.getElementById(connection_id + "-load-more-text");

    const add_room_button = <HTMLButtonElement>document.getElementById(connection_id + "-room-add");
    const add_private_room_button = <HTMLButtonElement>document.getElementById(connection_id + "-private-room-add");
    const add_user_button = <HTMLButtonElement>document.getElementById(connection_id + "-user-add");

    const popup_container = <HTMLDivElement>document.getElementById(connection_id + "-popup-blur");
    const popup_close = <HTMLImageElement>document.getElementById(connection_id + "-popup-close");

    const invite = <HTMLDivElement>document.getElementById(connection_id + "-invite");
    const invite_user_groups = <HTMLSelectElement>document.getElementById(connection_id + "-invite-user-group");
    const invite_user_reply = <HTMLDivElement>document.getElementById(connection_id + "-invite-user-reply");
    const invite_qr_code = <HTMLCanvasElement>document.getElementById(connection_id + "-invite-qr-code");
    const invite_popup = <HTMLFormElement>document.getElementById(connection_id + "-invite-user");

    const add_room_popup = <HTMLFormElement>document.getElementById(connection_id + "-create-room");
    const add_room_name = <HTMLInputElement>document.getElementById(connection_id + "-create-room-name");
    const add_room_type = <HTMLSelectElement>document.getElementById(connection_id + "-create-room-type");
    const add_room_position = <HTMLInputElement>document.getElementById(connection_id + "-create-room-position");

    const add_user_popup = <HTMLFormElement>document.getElementById(connection_id + "-create-user");
    const add_user_name = <HTMLInputElement>document.getElementById(connection_id + "-create-user-name");
    const add_user_group = <HTMLSelectElement>document.getElementById(connection_id + '-create-user-group');
    const add_user_email = <HTMLInputElement>document.getElementById(connection_id + '-create-user-email');

    const voice_view = <HTMLDivElement>document.getElementById(connection_id + "-voice-view");
    const room_drawer = <HTMLDivElement>document.getElementById(connection_id + "-room-drawer");
    const user_drawer = <HTMLDivElement>document.getElementById(connection_id + "-user-drawer");
    const room_drawer_toggle = <HTMLButtonElement>document.getElementById(connection_id + "-room-drawer-toggle");
    const user_drawer_toggle = <HTMLButtonElement>document.getElementById(connection_id + "-user-drawer-toggle");
    const drawer_backdrop = <HTMLDivElement>document.getElementById(connection_id + "-drawer-backdrop");

    const rebuttal: RebuttalClientInternal = {
        app,
        ws: null,
        user_list: [],
        room_list: [],
        rooms: new Map(),
        last_user_activity_at: Date.now(),
        pending_messages: new Map(),
        active_upload_count: 0,
        pending_private_rooms: new Map(),
        pending_jump_ref: null,
        admin_private_rooms: [],
        current_view: null,
        current_voice: null,
        voice_routing: 'p2p',
        sfu_upstream_pc: null,
        sfu_upstream_transceivers: {},
        sfu_pending_candidates: [],
        connection_id,
        context_menus: new Map(),
        send: create_sender(),
        popups: {},
        state: ServerState.NO_CONNECTION,
        server_image_url: "",
        server_name: "",
        server_motd: "",
        session_conn_uuid: initial_conn_uuid,
        device_descriptor: initial_device,
        pending_auth_action: null,
        two_factor_enabled: false,
        pending_two_factor_secret: null,
        pending_two_factor_uri: null,
        devices: [],
        uploads: [],
        server_config: null,
        user_uuid: null,
        peer_id: null,
        user_friendly_name: "",
        user_email: "",
        user_permissions: [],
        server_groups: {},

        last_chat_y_pos: 0,
        following_bottom: true,
        cached_file_uploads: [],
        active_voice_recording: null,
        peers: new Map(),
        cached_tags: [],
        cached_replies: [],
        autocompleteing: false,
        autocompletestart: null,
        autocompleteselection: 0,
        window_mgr: null,
        hostname,
        username: credentials.username,
        password: credentials.password,
        autoconnect: credentials.autoconnect,
        invite: credentials.invite,
        remember_password: credentials.remember_password ?? false,
        skip_scroll_calc: false,
        el: {
            load_more_text,
            room_list,
            user_list,
            core_view,
            mid_view,
            announcement_view,
            stage_text_pane,
            stage_audience_bar,
            text_view,
            text_input,
            text_send_btn,
            pending_spinner,
            voice_record_btn,
            voice_record_bar,
            voice_record_cancel,
            voice_record_timer,
            voice_view,
            login_go_signup,
            login_form,
            login_view,
            login_name,
            login_password,
            login_image,
            login_desc,
            login_reply,
            login_disconnected,
            login_twofa,
            login_twofa_label,
            text_chat_scroller,
            scroll_bottom_btn,
            text_input_form,
            text_auto_complete,
            dnd: text_drag_and_drop,
            dnd_outer: text_drag_and_drop_outer,
            dnd_cancel: text_drag_and_drop_cancel,
            reply_queue,
            add_room_button,
            add_private_room_button,
            add_user_button,
            popup_container,
            popup_close,
            invite,
            invite_popup,
            invite_qr_code,
            invite_user_groups,
            invite_user_reply,
            signup_view,
            signup_desc,
            signup_form,
            signup_image,
            signup_friendly_name,
            signup_name,
            signup_pass1,
            signup_pass2,
            signup_reply,
            signup_disconnected,
            signup_go_login,
            add_room_popup,
            add_room_name,
            add_room_type,
            add_room_position,
            add_user_popup,
            add_user_name,
            add_user_email,
            add_user_group,
            room_drawer,
            user_drawer,
            room_drawer_toggle,
            user_drawer_toggle,
            drawer_backdrop,
        },
        show_sign_up,
        show_app,
        show_login,
        show_login_two_factor,
        clear_errors,
        add_error,
        set_user_uuid,
        set_user_list,
        get_app,
        get_state,
        get_server_image,
        set_server_image,
        get_server_name,
        set_server_name,
        set_server_motd,
        get_server_motd,
        get_server_url,
        get_session_conn_uuid,
        rotate_session_conn_uuid,
        get_device_descriptor,
        get_two_factor_enabled,
        set_two_factor_enabled,
        on_two_factor_setup_challenge,
        get_devices,
        set_devices,
        get_uploads,
        set_uploads,
        set_server_config,
        get_server_config,
        get_user_uuid,
        get_user_name,
        get_login,
        get_user_permissions,
        set_user_permissions,
        get_context_menu_permissions,
        set_context_menus,
        update_perms,
        get_server_groups,
        set_server_groups,
        on_invite_code,
        get_room,
        get_room_list,
        set_room_list,
        get_user_list,
        get_current_view,
        get_current_view_uuid,
        set_following_bottom,
        set_current_view,
        get_current_voice_room,
        hide_popups,
        get_users_by_partial_name,
        load_more_text: load_more_text_fn,
        connect,
        is_portrait_aspect,
        close_drawers,
        toggle_room_drawer,
        toggle_user_drawer,
        replace_all_peer_media,
        handle_sfu_upstream_packet,
        sync_sfu_upstream_media,
        cleanup_stream,
        am_i_watching,
        set_watching_me,
        set_watching,
        populate_room,
        populate_room_list,
        populate_voice_lobby,
        get_earliest_text_segment,
        get_live_stream,
        get_webcam_stream,
        update_connection_overlay,
        start_call,
        get_or_create_peer,
        get_peer_connection,
        get_connection_id,
        get_peer_id,
        set_peer_id,
        get_user_by_uuid,
        get_user_by_peer_id,
        peer_is_me,
        get_local_video_roles_by_mid,
        restart_stream,
        update_device_state,
        ensure_impolite_video_transceiver,
        update_remote_device_state,
        is_in_voice_room,
        user_is_me,
        close_connections,
        set_current_voice_room,
        popup_change_message,
        upload_file,
        update_pending_indicator,
        on_message_receipt,
        on_private_room_receipt,
        on_private_room_overview,
        get_highest_visible_idx,
        flush_seen_for_current_view,
        get_room_display_name,
        open_or_create_dm,
        on_message_react,
        on_update_seen,
        hang_up,
        show_custom_window,
        get_window_manager,
        close_custom_window,
        has_perm,
        get_or_reconstitute,
        reconstitute,
        update_autocomplete,
        autocomplete,
        find_cached_message,
        add_reply_reference,
        remove_reply_reference,
        replace_peer_media,
        sync_video_role,
        render_upload_queue,
        render_reply_queue,
        cancel_voice_note,
        send_voice_note,
        send_message,
        update_room_message_segment,
        create_peer_connection,
        populate_room_video,
        populate_user_list,
        jump_to_message,
        is_watching_me,
        begin_voice_note,
        perform_body_pix,
        request_missing_segment,
        highlight_target,
        init,
        get_or_create_room,
    };

    rebuttal.init(credentials);
    return rebuttal;
}