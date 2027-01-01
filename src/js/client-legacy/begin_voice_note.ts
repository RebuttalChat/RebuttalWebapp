import { format_media_duration } from "../audio_player.ts";
import { RebuttalClientInternal } from "../types.ts";
import { start_voice_note_recording } from '../voice_recorder.ts';

export async function begin_voice_note(this: RebuttalClientInternal) {
    if (this.active_voice_recording) return;
    this.el.text_input.style.display = 'none';
    this.el.voice_record_btn.style.display = 'none';
    this.el.voice_record_bar.style.display = 'flex';
    this.el.voice_record_timer.textContent = '0:00';
    this.el.text_send_btn.title = 'Send Voice Note';
    this.el.text_send_btn.alt = 'Send Voice Note';

    try {
        this.active_voice_recording = await start_voice_note_recording(
            this.get_app().create_audio_constraints(),
            (elapsed) => {
                this.el.voice_record_timer.textContent = format_media_duration(elapsed) || '0:00';
            },
        );

    } catch (err) {
        console.warn('Microphone access failed for voice note:', err);
        this.cancel_voice_note();
    }
}