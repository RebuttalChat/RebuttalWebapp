import { RebuttalClientInternal } from "../types";

export function cancel_voice_note(this: RebuttalClientInternal) {
    if (this.active_voice_recording) {
        this.active_voice_recording.cancel();
        this.active_voice_recording = null;
    }
    this.el.voice_record_bar.style.display = 'none';
    this.el.text_input.style.display = '';
    this.el.voice_record_btn.style.display = '';
    this.el.text_send_btn.title = 'Send Message';
    this.el.text_send_btn.alt = 'Send Message';
    this.el.text_input.focus();
}