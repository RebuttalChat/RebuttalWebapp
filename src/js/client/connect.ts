import { handle_message } from "../protocol";
import { RebuttalClientInternal } from "../types";
let reconnect_time = 500;

export function connect(this: RebuttalClientInternal) {
    let ipc_location: string = "";
    if (!this.app.is_running_in_electron()) {
        ipc_location = "wss://" + location.hostname + (location.port ? ':' + location.port : '') + "/ipc";
    } else {
        if (!this.hostname) {
            return;
        }
        ipc_location = this.hostname.href;
    }
    if (ipc_location == "") {
        throw new Error("No url to connect to");
    }
    try {
        this.ws = new WebSocket(ipc_location);
    } catch (e) {
        this.el.login_disconnected.style.display = '';
        this.el.signup_disconnected.style.display = '';
        console.log(e);
        return;
    }
    reconnect_time = 1000;
    this.send.ws = this.ws;
    this.ws.onmessage = (message) => {
        if (!message.data || !(typeof message.data === 'string')) {
            console.log("Message missing data");
            return;
        }
        const unknown_packet: unknown = JSON.parse(message.data);
        handle_message(this, unknown_packet);
    };
    this.ws.onclose = (event: CloseEvent) => {
        this.add_error(event.reason);
        this.el.login_disconnected.style.display = '';
        this.el.signup_disconnected.style.display = '';
        this.el.login_twofa.style.display = 'none';
        this.el.login_twofa.value = '';

        this.peer_id = null;
        this.pending_messages.clear();
        this.update_pending_indicator();
        this.current_voice = null;
        this.close_connections();
        this.set_current_voice_room(null);

        const active_tab = this.get_app().get_active_tab();
        if (active_tab === null || active_tab === this.connection_id) {
            const client_settings = document.getElementById('popupsettings');
            if (client_settings) {
                client_settings.style.display = 'none';
            }
            const server_settings = document.getElementById('popupserver');
            if (server_settings) {
                server_settings.style.display = 'none';
            }
            this.window_mgr?.hide_overlay();
            this.get_app().hide_custom();
            this.get_app().close_context_menu();
            this.get_app().close_fullscreen();
        }

        this.show_login();
        this.ws = null;
        if (this.manual_disconnect) {
            return;
        }
        setTimeout(() => { this.connect() }, reconnect_time);
        reconnect_time += 1000;
        if (reconnect_time > 60000) {
            reconnect_time = 60000;
        }
    };
};