import { RebuttalClientInternal } from '../types';
import { render_text_room } from './render_text_room';
import { render_voice_room } from './render_voice_room';
import { render_announcement_room } from './render_announcement_room';
import { render_stage_room } from './render_stage_room';

export function populate_room(this: RebuttalClientInternal) {
    if (!this.current_view) {
        return;
    }
    const room = this.get_current_view();
    if (!room) {
        this.el.core_view.replaceChildren();
        return;
    }

    const voiceroom = this.get_current_voice_room();
    if (!voiceroom) {
        this.el.voice_view.replaceChildren();
    }

    switch (room.type) {
        case 'voice':
            render_voice_room(this, room);
            break;
        case 'announcement':
            render_announcement_room(this, room);
            break;
        case 'stage':
            render_stage_room(this, room);
            break;
        case 'text':
        default:
            render_text_room(this, room, true);
            break;
    }
}
