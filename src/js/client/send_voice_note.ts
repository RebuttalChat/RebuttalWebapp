import { RebuttalClientInternal } from "../types";

export async function send_voice_note(this: RebuttalClientInternal) {
    const recording = this.active_voice_recording;
    if (!recording) return;
    this.active_voice_recording = null;

    const room = this.get_current_view();
    const replies = [...this.cached_replies];

    this.el.voice_record_bar.style.display = 'none';
    this.el.text_input.style.display = '';
    this.el.voice_record_btn.style.display = '';
    this.el.text_send_btn.title = 'Send Message';
    this.el.text_send_btn.alt = 'Send Message';

    const file = await recording.stop_and_get_file();
    if (!file || !room) return;

    this.cached_replies = [];
    this.render_reply_queue();

    try {
        console.log('[send_voice_note] Starting upload:', file.name);
        const uploaded = await this.upload_file(file);
        console.log('[send_voice_note] Upload finished, dispatching message:', uploaded.path);
        const msg = {
            text: '',
            tags: [],
            url: [],
            attachment: [uploaded.path],
            reply: replies,
        };

        const req_id = this.send.message(room.id, msg);
        this.pending_messages.set(req_id, { room_id: room.id, message: msg });
        this.update_pending_indicator();
    } catch (err) {
        console.warn('Voice note upload failed:', err);
    }
}