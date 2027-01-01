import { RebuttalClientInternal } from "../types";

export function send_message(this: RebuttalClientInternal) {
    const text = this.el.text_input.value;
    const room_id = this.get_current_view()!.id;
    const tags = [...this.cached_tags];
    const replies = [...this.cached_replies];
    const upload_files = [...this.cached_file_uploads];

    if (upload_files.length > 0) {
        console.log(`[send_message] Starting upload of ${upload_files.length} file(s):`, upload_files.map((f) => f.name));
        void Promise.allSettled(
            upload_files.map(async (file) => {
                const uploaded = await this.upload_file(file);
                return uploaded.path;
            }),
        ).then((results) => {
            console.log(`[send_message] Uploads finished (${results.length} settled)`);
            const attachments: string[] = [];
            const failed_files: File[] = [];

            results.forEach((res, idx) => {
                if (res.status === 'fulfilled') {
                    attachments.push(res.value);
                } else {
                    failed_files.push(upload_files[idx]);
                    console.warn(`File upload failed (${upload_files[idx].name}):`, res.reason);
                }
            });

            const has_payload =
                attachments.length > 0 || text.trim().length > 0 || replies.length > 0;

            if (has_payload) {
                console.log('[send_message] Dispatching message with attachments:', attachments);
                const msg = {
                    text,
                    tags,
                    url: [],
                    attachment: attachments,
                    reply: replies,
                };
                const req_id = this.send.message(room_id, msg);
                this.pending_messages.set(req_id, { room_id, message: msg });
                this.update_pending_indicator();
            }

            if (failed_files.length > 0) {
                if (!has_payload) {
                    this.cached_file_uploads.push(...failed_files);
                    this.render_upload_queue();
                }
            }
        });
    } else {
        const msg = {
            text,
            tags,
            url: [],
            attachment: [],
            reply: replies,
        };
        const req_id = this.send.message(room_id, msg);
        this.pending_messages.set(req_id, { room_id, message: msg });
        this.update_pending_indicator();
    }
    this.el.text_input.value = '';
    this.cached_tags = [];
    this.cached_replies = [];
    this.render_reply_queue();
    this.cached_file_uploads = [];
    this.render_upload_queue();
    this.populate_room();
    this.el.text_input.focus();
};
