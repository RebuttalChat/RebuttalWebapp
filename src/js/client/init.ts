import app_template_server_icon from '../../templates/app_server_icon.html';
import { ClientCredentials, ContextMenuItem, RebuttalClientInternal } from "../types";
import { create_window_manager } from "../windows";

export function init(this: RebuttalClientInternal, credentials: ClientCredentials) {
    this.window_mgr = create_window_manager(this);
    this.el.room_drawer_toggle.onclick = () => { this.toggle_room_drawer(); };
    this.el.user_drawer_toggle.onclick = () => { this.toggle_user_drawer(); };
    this.el.drawer_backdrop.onclick = () => { this.close_drawers(); };
    window.matchMedia("(max-aspect-ratio: 1/1)").addEventListener("change", () => {
        this.close_drawers();
    });
    this.el.login_go_signup.onclick = () => {
        this.show_sign_up();
    }
    this.el.signup_go_login.onclick = () => {
        this.show_login();
    }
    if (credentials.invite) {
        this.show_sign_up();
    } else {
        this.show_login();
    }
    // No specific invite, fallback to infinite sign_up.
    credentials.invite = "sign_up";
    // Add callback to cancel sending attachments
    this.el.dnd_cancel.onclick = () => {
        this.cached_file_uploads = [];
        this.render_upload_queue();
    };
    const attach_files = (files: FileList | null | undefined): boolean => {
        if (!files || files.length === 0) {
            return false;
        }
        let added = false;
        for (const file of files) {
            this.cached_file_uploads.push(file);
            added = true;
        }
        if (added) {
            this.render_upload_queue();
        }
        return added;
    };

    const handle_dragover = (event: DragEvent) => {
        event.preventDefault();
    };
    const handle_drop = (event: DragEvent) => {
        if (attach_files(event.dataTransfer?.files)) {
            event.preventDefault();
        }
    };

    this.el.text_view.ondragover = handle_dragover;
    this.el.text_view.ondrop = handle_drop;
    this.el.text_input.ondragover = handle_dragover;
    this.el.text_input.ondrop = handle_drop;
    this.el.text_input.onpaste = (event: ClipboardEvent) => {
        if (attach_files(event.clipboardData?.files)) {
            event.preventDefault();
        }
    };
    // Callback to scroller moved
    const scroller = this.el.text_chat_scroller;
    this.el.scroll_bottom_btn.onclick = () => {
        this.set_following_bottom(true, true);
    };
    const pin_to_bottom = () => {
        if (scroller.clientHeight === 0 || !this.following_bottom) { return; }
        scroller.scrollTop = scroller.scrollHeight;
    };

    const content_resize_observer = new ResizeObserver(pin_to_bottom);
    content_resize_observer.observe(scroller);
    for (const child of scroller.children) {
        content_resize_observer.observe(child);
    }

    new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node instanceof Element) {
                    content_resize_observer.observe(node);
                }
            }
            for (const node of mutation.removedNodes) {
                if (node instanceof Element) {
                    content_resize_observer.unobserve(node);
                }
            }
        }
        pin_to_bottom();
    }).observe(scroller, { childList: true });

    const break_follow_on_user_scroll = () => {
        if (this.following_bottom) {
            this.set_following_bottom(false);
        }
    };
    scroller.addEventListener('wheel', break_follow_on_user_scroll, { passive: true });
    scroller.addEventListener('touchmove', break_follow_on_user_scroll, { passive: true });

    scroller.onscroll = () => {
        this.last_chat_y_pos = scroller.scrollHeight - (scroller.scrollTop + scroller.clientHeight);
        this.flush_seen_for_current_view();
    };

    const mark_active = () => {
        this.last_user_activity_at = Date.now();
        this.flush_seen_for_current_view();
    };
    /* User activity callbacks, used to mark as seen */
    window.addEventListener('pointermove', mark_active, { passive: true });
    window.addEventListener('pointerdown', mark_active, { passive: true });
    window.addEventListener('keydown', mark_active);
    window.addEventListener('focus', mark_active);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            mark_active();
        }
    });

    const server_icon = <HTMLImageElement>this.reconstitute(app_template_server_icon, { client: this.connection_id });
    server_icon.onclick = () => {
        this.get_app().set_active_tab(this.connection_id);
    };
    server_icon.oncontextmenu = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const is_connected = this.ws !== null && this.ws.readyState === WebSocket.OPEN;
        const items: ContextMenuItem[] = [];
        if (is_connected) {
            items.push({
                text: "Disconnect",
                class: "",
                callback: () => {
                    this.manual_disconnect = true;
                    this.autoconnect = false;
                    this.close_connections();
                    this.ws?.close();
                },
            });
        } else {
            items.push({
                text: "Connect",
                class: "",
                callback: () => {
                    this.manual_disconnect = false;
                    this.connect();
                },
            });
        }
        items.push({
            text: "Remove Profile",
            class: "contextremoveroom",
            callback: () => {
                this.manual_disconnect = true;
                this.ws?.close();
                this.close_connections();
                this.get_app().remove_tab(this.connection_id);
            },
        });
        this.get_app().show_context_menu(items, e);
    };

    this.app.add_tab(server_icon);

    // Callback for create-room
    this.el.add_room_button.onclick = () => {
        this.window_mgr?.open_create_room(this.room_list.length, (name, room_type, position) => {
            this.send.create_room(name, room_type, position);
        });
    };

    this.el.add_private_room_button.onclick = () => {
        this.window_mgr?.open_create_private_room(
            this.user_list,
            this.get_user_uuid() ?? undefined,
            (room_type, members, room_name) => {
                const req_id = this.send.create_private_room(room_type, members, room_name);
                this.pending_private_rooms.set(req_id, (room_id) => {
                    if (room_id) {
                        this.set_current_view(room_id);
                        if (room_type === 'voice') {
                            this.send.join_room(room_id);
                        }
                    }
                });
            },
        );
    };

    // Callback for create-user-invite
    this.el.add_user_button.onclick = () => {
        this.window_mgr?.open_create_invite(Object.keys(this.server_groups), (group_name) => {
            this.send.invite(group_name);
        });
    };
    this.el.popup_close.onclick = () => { this.hide_popups() };
    // Hide all Popups now
    this.hide_popups();
    // Callback to scroller reached top
    new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.intersectionRatio > 0) {
                this.load_more_text();
            }
        });
    }, { root: scroller }).observe(this.el.load_more_text);
    /* Helper to clear form */
    const clear_room_form = () => {
        this.el.add_room_name.value = "";
        this.el.add_room_position.value = "0";
        this.el.add_room_popup.style.display = 'none';
    }
    /* Create room */
    this.el.add_room_popup.onsubmit = (e) => {
        e.preventDefault();
        const name = this.el.add_room_name.value;
        const type = this.el.add_room_type.value;
        if (type != "voice" && type != "text") {
            return;
        }
        try {
            const position = parseInt(this.el.add_room_position.value);
            if (name.length > 0 && type.length > 0) {
                clear_room_form();
                this.hide_popups();
                this.send.create_room(name, type, position);
            }
        } catch (_err) {
            return;
        }
    }
    /* Create invite */
    this.el.invite_popup.onsubmit = (event) => {
        event.preventDefault();
        this.send.invite(this.el.invite_user_groups.value);
    }
    /* Use invite to create account */
    this.el.signup_form.onsubmit = (event) => {
        event.preventDefault();
        if (!this.invite) {
            this.el.signup_reply.textContent = "Invalid invite code";
            return;
        }
        if (this.el.signup_pass1.value == this.el.signup_pass2.value && this.el.signup_pass1.value.length > 9) {
            this.username = this.el.login_name.value = this.el.signup_name.value;
            this.password = this.el.login_password.value = this.el.signup_pass1.value;
            const friendly_name = this.el.signup_friendly_name.value;
            if (friendly_name.length > 3 && friendly_name.match(/^[a-zA-Z0-9-_ ]+$/)) {
                this.pending_auth_action = 'signup';
                this.send.signup(
                    this.invite,
                    friendly_name,
                    this.username,
                    this.password,
                    this.session_conn_uuid,
                    this.device_descriptor,
                );
            } else {
                this.el.signup_reply.textContent = "Friendly name must be at least 3 characters long and /a-zA-Z0-9-_ /";
            }
        } else {
            this.el.signup_reply.textContent = "Passwords must match and be at least 10 characters long.";
        }
    }
    /* Login */
    this.el.login_form.onsubmit = (event) => {
        event.preventDefault();
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            this.manual_disconnect = false;
            this.username = this.el.login_name.value;
            this.password = this.el.login_password.value;
            this.autoconnect = true;
            this.connect();
            return;
        }
        const code = this.el.login_twofa.value.length > 0 ? this.el.login_twofa.value : undefined;
        if (code !== undefined) {
            this.send.login_two_factor(code);
            this.el.login_twofa.value = "";
            return;
        }
        this.username = this.el.login_name.value;
        this.password = this.el.login_password.value;
        this.pending_auth_action = 'login';
        this.send.login(
            this.username,
            this.password,
            'v1',
            this.session_conn_uuid,
            this.device_descriptor,
        );
    };

    // Callback to send message
    this.el.text_input.oninput = (event: Event) => {
        console.log(event);
        const ievent = event as InputEvent;
        if (ievent.target == null) { return; }

        // We've written an @ and not already autocompleteing
        if ((!this.autocompleteing) && ievent.inputType === 'insertText' && ievent.data === '@') {
            this.autocompleteing = true;
            this.autocompletestart = this.el.text_input.selectionStart;
            this.autocompleteselection = 0;
            return;
        }
        // We've moved before the @. Stop autocompleteing
        if (this.el.text_input.selectionStart != null && this.autocompletestart && this.el.text_input.selectionStart < this.autocompletestart) {
            this.autocompleteing = false;
            this.autocompletestart = 0;
            this.autocompleteselection = 0;
            return;
        }
        // We're currently autocompleteing
        if (this.autocompleteing && this.autocompletestart && this.el.text_input.selectionStart != null) {
            console.log("Caret : " + this.el.text_input.selectionStart + " End : " + this.el.text_input.value.length);
            const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart);
            console.log(so_far);
            const user_list = this.get_users_by_partial_name(so_far);
            console.log(user_list);
            this.update_autocomplete(user_list);
        }
    }
    this.el.text_input.onkeydown = (event) => {
        if (this.autocompleteing && this.autocompletestart && this.el.text_input.selectionStart != null) {
            const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart - 1);
            const user_list = this.get_users_by_partial_name(so_far);
            if (event.key === ' ' || event.key === 'Enter' || event.key === 'Tab') {
                this.autocomplete(null);
                return false;
            }
            if (event.key == 'ArrowUp') {
                if (this.autocompleteselection > 0) {
                    this.autocompleteselection--;
                }
                this.update_autocomplete(user_list);
                return false;
            }
            if (event.key == 'ArrowDown') {
                if (this.autocompleteselection < (user_list.length - 1)) {
                    this.autocompleteselection++;
                }
                this.update_autocomplete(user_list);
                return false;
            }
            if (event.key == 'Escape') {
                this.autocompleteselection = 0;
                this.autocompleteing = false;
                this.autocompletestart = 0;
                this.update_autocomplete(null);
                return false;
            }
        }

        if (event.key === "Enter") {
            if (event.shiftKey) {
                return true;
            }
            event.preventDefault();
            this.send_message();
            return false;
        }
    }
    this.el.voice_record_btn.onclick = () => {
        void this.begin_voice_note();
    };
    this.el.voice_record_cancel.onclick = () => {
        this.cancel_voice_note();
    };
    this.el.text_input_form.onsubmit = (event) => {
        if (event) { event.preventDefault(); }
        if (this.active_voice_recording) {
            void this.send_voice_note();
        } else {
            this.send_message();
        }
        return false;
    };

    this.el.dnd_outer.style.display = 'none';
    this.connect();
}