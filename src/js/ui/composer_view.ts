
import type {
    RoomUUID,
    UserUUID,
    v1_shared_message_ephemeral,
    v1_shared_message_reference,
    v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_dnd_item from '../../templates/client-dnd-item.html';
import client_template_reply_queue_pill from '../../templates/client-reply-queue-pill.html';
import client_template_text_complete from '../../templates/client-text-autocomplete.html';
import type { AppEngine } from '../app/types';
import { format_media_duration } from '../audio_player';
import type { ClientEngine } from '../client/types';
import { hydrate_template } from './dom';
import { create_voice_audio_pipeline } from '../sound_reader';
import { resolve_asset_url } from '../client/client_engine';

export interface ComposerViewDeps {
    app: AppEngine;
    client: ClientEngine;
    is_electron: boolean;
    drop_target: HTMLElement;
    dnd_outer: HTMLElement;
    dnd_list: HTMLElement;
    dnd_cancel: HTMLButtonElement;
    reply_queue: HTMLElement;
    input_form: HTMLFormElement;
    text_input: HTMLTextAreaElement;
    voice_record_bar: HTMLElement;
    voice_record_cancel: HTMLButtonElement;
    voice_record_timer: HTMLElement;
    voice_record_btn: HTMLButtonElement;
    pending_spinner: HTMLElement;
    text_send_btn: HTMLInputElement;
    autocomplete_box: HTMLElement;
    on_message_submitted?: () => void;
    on_reply_queue_changed?: () => void;
}

export interface ComposerView {
    add_reply(ref: v1_shared_message_reference): void;
    remove_reply(ref: v1_shared_message_reference): void;
    has_active_reply(): boolean;
    dispose(): void;
}

interface PendingUploadBatch {
    room_id: RoomUUID;
    text: string;
    tags: UserUUID[];
    replies: v1_shared_message_reference[];
}


export interface VoiceRecording {
    stop_and_get_file(): Promise<File | null>;
    cancel(): void;
}

function encode_wav_mono_16bit(chunks: Float32Array[], sample_rate: number): Blob {
    let total_samples = 0;
    for (const chunk of chunks) {
        total_samples += chunk.length;
    }

    const data_bytes = total_samples * 2;
    const buffer = new ArrayBuffer(44 + data_bytes);
    const view = new DataView(buffer);

    const write_str = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    };

    write_str(0, 'RIFF');
    view.setUint32(4, 36 + data_bytes, true);
    write_str(8, 'WAVE');
    write_str(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sample_rate, true);
    view.setUint32(28, sample_rate * 2, true); // Byte rate
    view.setUint16(32, 2, true); // Block align
    view.setUint16(34, 16, true); // Bits per sample
    write_str(36, 'data');
    view.setUint32(40, data_bytes, true);

    let offset = 44;
    for (const chunk of chunks) {
        for (let i = 0; i < chunk.length; i++) {
            const clamped = Math.max(-1, Math.min(1, chunk[i]));
            const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
            view.setInt16(offset, int16, true);
            offset += 2;
        }
    }

    return new Blob([buffer], { type: 'audio/wav' });
}

function start_ogg_recording(
    stream: MediaStream,
    mime_type: string,
    on_tick?: (elapsed_seconds: number) => void,
): VoiceRecording {
    const recorder = new MediaRecorder(stream, { mimeType: mime_type });
    const chunks: BlobPart[] = [];
    let cancelled = false;
    const started_at = Date.now();

    const timer_id = window.setInterval(() => {
        if (on_tick) {
            on_tick(Math.floor((Date.now() - started_at) / 1000));
        }
    }, 250);

    const cleanup = () => {
        window.clearInterval(timer_id);
        for (const track of stream.getTracks()) {
            track.stop();
        }
    };

    recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
        }
    };

    recorder.start();

    return {
        cancel() {
            if (cancelled) return;
            cancelled = true;
            try {
                if (recorder.state !== 'inactive') {
                    recorder.stop();
                }
            } catch {
                /* ignore */
            }
            cleanup();
        },
        stop_and_get_file(): Promise<File | null> {
            return new Promise((resolve) => {
                if (cancelled) {
                    cleanup();
                    resolve(null);
                    return;
                }
                const finish = () => {
                    cleanup();
                    if (cancelled || chunks.length === 0) {
                        resolve(null);
                        return;
                    }
                    const blob = new Blob(chunks, { type: 'audio/ogg' });
                    resolve(new File([blob], `voice-note-${Date.now()}.ogg`, { type: 'audio/ogg' }));
                };

                if (recorder.state === 'inactive') {
                    finish();
                } else {
                    recorder.onstop = finish;
                    recorder.stop();
                }
            });
        },
    };
}

async function start_wav_recording(
    stream: MediaStream,
    on_tick?: (elapsed_seconds: number) => void,
): Promise<VoiceRecording> {
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') {
        await ctx.resume();
    }
    const recorded_sample_rate = ctx.sampleRate || 48000;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silent_gain = ctx.createGain();
    silent_gain.gain.value = 0;

    const pcm_chunks: Float32Array[] = [];
    let cancelled = false;
    const started_at = Date.now();

    const timer_id = window.setInterval(() => {
        if (on_tick) {
            on_tick(Math.floor((Date.now() - started_at) / 1000));
        }
    }, 250);

    processor.onaudioprocess = (ev: AudioProcessingEvent) => {
        if (cancelled) return;
        const input = ev.inputBuffer.getChannelData(0);
        pcm_chunks.push(new Float32Array(input));
    };

    source.connect(processor);
    processor.connect(silent_gain);
    silent_gain.connect(ctx.destination);

    const cleanup = () => {
        window.clearInterval(timer_id);
        processor.disconnect();
        source.disconnect();
        silent_gain.disconnect();
        void ctx.close().catch(() => { });
        for (const track of stream.getTracks()) {
            track.stop();
        }
    };

    return {
        cancel() {
            if (cancelled) return;
            cancelled = true;
            pcm_chunks.length = 0;
            cleanup();
        },
        // eslint-disable-next-line @typescript-eslint/require-await
        async stop_and_get_file(): Promise<File | null> {
            cleanup();
            if (cancelled || pcm_chunks.length === 0) {
                return null;
            }
            const blob = encode_wav_mono_16bit(pcm_chunks, recorded_sample_rate);
            return new File([blob], `voice-note-${Date.now()}.wav`, { type: 'audio/wav' });
        },
    };
}
export async function start_voice_note_recording(
    audio_constraints: MediaTrackConstraints,
    on_tick?: (elapsed_seconds: number) => void,
): Promise<VoiceRecording> {
    const raw_stream = await navigator.mediaDevices.getUserMedia({
        audio: audio_constraints,
        video: false,
    });

    const pipeline = create_voice_audio_pipeline(raw_stream);
    const wrap_recording = (rec: VoiceRecording): VoiceRecording => ({
        cancel() {
            rec.cancel();
            pipeline.teardown();
            for (const track of raw_stream.getTracks()) {
                track.stop();
            }
        },
        async stop_and_get_file() {
            try {
                return await rec.stop_and_get_file();
            } finally {
                pipeline.teardown();
                for (const track of raw_stream.getTracks()) {
                    track.stop();
                }
            }
        },
    });

    const ogg_candidates = ['audio/ogg;codecs=opus', 'audio/ogg'];
    for (const candidate of ogg_candidates) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
            return wrap_recording(start_ogg_recording(pipeline.stream, candidate, on_tick));
        }
    }

    return wrap_recording(await start_wav_recording(pipeline.stream, on_tick));
}


export function mount_composer_view(deps: ComposerViewDeps): ComposerView {
    const cached_tags: UserUUID[] = [];
    const cached_replies: v1_shared_message_reference[] = [];
    const cached_file_uploads: File[] = [];
    const pending_uploads = new Map<string, PendingUploadBatch>();
    const pending_receipts = new Set<string>();

    let autocompleting = false;
    let autocomplete_start = 0;
    let autocomplete_selection = 0;
    let active_voice_recording: VoiceRecording | null = null;
    let batch_counter = 0;

    const update_pending_indicator = (): void => {
        const busy = pending_uploads.size > 0 || pending_receipts.size > 0;
        deps.pending_spinner.style.display = busy ? '' : 'none';
    };

    const render_reply_queue = (): void => {
        const bar = deps.reply_queue;
        bar.replaceChildren();
        if (cached_replies.length === 0) {
            bar.style.display = 'none';
            deps.on_reply_queue_changed?.();
            return;
        }
        bar.style.display = 'flex';
        const theme = deps.app.get_settings().theme;
        for (const ref of cached_replies) {
            const room = deps.client.get_room(ref.room_id);
            const cached_msg = deps.client.find_cached_message(ref);
            let avatar_src = '';
            let label_text = `↪ #${room ? room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;

            if (cached_msg) {
                const ref_user = cached_msg.user_id
                    ? deps.client.get_user_by_id(cached_msg.user_id)
                    : null;
                const author_name =
                    cached_msg.type === 'webhook'
                        ? cached_msg.user_name || 'Webhook'
                        : ref_user
                            ? ref_user.name
                            : '[deleted user]';
                let avatar_user_id: UserUUID | null = null;
                let avatar_is_fallback = false;
                if (cached_msg.type === 'webhook') {
                    avatar_src = cached_msg.img
                        ? resolve_asset_url(deps.client.hostname, deps.is_electron, cached_msg.img)
                        : `img/${theme}/avatar.svg`;
                    avatar_is_fallback = !cached_msg.img;
                } else {
                    avatar_user_id = cached_msg.user_id ?? null;
                    const av = deps.client.get_user_avatar(avatar_user_id);
                    avatar_src = av.src;
                    avatar_is_fallback = av.is_fallback;
                }

                const snippet =
                    cached_msg.text.length > 36
                        ? `${cached_msg.text.slice(0, 36).trimEnd()}…`
                        : cached_msg.text || '[attachment]';
                label_text = `#${room ? room.name : ref.room_id.slice(0, 6)} · ${author_name}: ${snippet}`;

                const { root: pill } = hydrate_template(client_template_reply_queue_pill, {
                    avatar: avatar_src,
                    label: label_text,
                });
                const chip_img = pill.querySelector<HTMLImageElement>('.reply-ref-avatar');
                if (chip_img) {
                    if (avatar_user_id) {
                        chip_img.dataset.avatarUserId = avatar_user_id;
                    }
                    if (avatar_is_fallback) {
                        chip_img.dataset.src = 'avatar.svg';
                    } else {
                        delete chip_img.dataset.src;
                    }
                }
                const remove_btn = pill.querySelector<HTMLButtonElement>('.reply-queue-remove');
                if (remove_btn) {
                    remove_btn.onclick = () => remove_reply(ref);
                }
                bar.appendChild(pill);
                continue;
            }

            const { root: pill } = hydrate_template(client_template_reply_queue_pill, {
                avatar: avatar_src,
                label: label_text,
            });
            pill.querySelector('.reply-ref-avatar')?.remove();

            const remove_btn = pill.querySelector<HTMLButtonElement>('.reply-queue-remove');
            if (remove_btn) {
                remove_btn.onclick = () => remove_reply(ref);
            }
            bar.appendChild(pill);
        }
        deps.on_reply_queue_changed?.();
    };

    const add_reply = (ref: v1_shared_message_reference): void => {
        const exists = cached_replies.some(
            (r) => r.room_id === ref.room_id && r.idx === ref.idx,
        );
        if (!exists) {
            cached_replies.push(ref);
            render_reply_queue();
        }
        deps.text_input.focus();
    };

    const remove_reply = (ref: v1_shared_message_reference): void => {
        const idx = cached_replies.findIndex(
            (r) => r.room_id === ref.room_id && r.idx === ref.idx,
        );
        if (idx >= 0) {
            cached_replies.splice(idx, 1);
            render_reply_queue();
        }
    };

    const render_upload_queue = (): void => {
        const outer = deps.dnd_outer;
        const list = deps.dnd_list;
        list.replaceChildren();
        if (cached_file_uploads.length === 0) {
            outer.style.display = 'none';
            return;
        }
        outer.style.display = 'flex';
        cached_file_uploads.forEach((file, index) => {
            const { root: item } = hydrate_template(client_template_dnd_item, {
                name: file.name,
            });
            const img = item.querySelector<HTMLImageElement>('.dnd-preview-thumb');
            const badge = item.querySelector<HTMLElement>('.dnd-preview-badge');
            const remove_btn = item.querySelector<HTMLButtonElement>('.dnd-preview-remove');

            if (file.type.startsWith('image/')) {
                badge?.remove();
                if (img) {
                    const obj_url = URL.createObjectURL(file);
                    img.src = obj_url;
                    img.onload = () => URL.revokeObjectURL(obj_url);
                }
            } else {
                img?.remove();
            }

            if (remove_btn) {
                remove_btn.onclick = () => {
                    cached_file_uploads.splice(index, 1);
                    render_upload_queue();
                };
            }
            list.appendChild(item);
        });
    };

    const attach_files = (files: FileList | null | undefined): boolean => {
        if (!files || files.length === 0) {
            return false;
        }
        for (const file of files) {
            cached_file_uploads.push(file);
        }
        render_upload_queue();
        return true;
    };

    const update_autocomplete = (user_list: v1_shared_user[] | null): void => {
        const box = deps.autocomplete_box;
        if (!user_list || user_list.length === 0) {
            box.style.display = 'none';
            box.replaceChildren();
            return;
        }
        box.style.display = '';
        box.replaceChildren();
        user_list.forEach((user, idx) => {
            const selected = idx === autocomplete_selection ? 'selected' : '';
            const av = deps.client.get_user_avatar(user.id);
            const { root } = hydrate_template(client_template_text_complete, {
                client: deps.client.profile_id,
                selected,
                userid: user.id,
                username: user.name,
                src: av.src,
            });
            const img = root.querySelector<HTMLImageElement>('.autocompleteentryimg');
            if (img) {
                img.dataset.avatarUserId = user.id;
                if (av.is_fallback) {
                    img.dataset.src = 'avatar.svg';
                } else {
                    delete img.dataset.src;
                }
            }
            root.onclick = () => {
                apply_autocomplete(user.id);
            };
            box.appendChild(root);
        });
    };

    const cancel_autocomplete = (): void => {
        autocompleting = false;
        autocomplete_start = 0;
        autocomplete_selection = 0;
        update_autocomplete(null);
    };

    const apply_autocomplete = (user_id: UserUUID | null): void => {
        if (!autocompleting) {
            return;
        }
        const caret = deps.text_input.selectionStart ?? 0;
        const so_far = deps.text_input.value.substring(autocomplete_start, caret);
        const candidates = deps.client.get_users_by_partial_name(so_far);
        const user =
            user_id !== null
                ? deps.client.get_user_by_id(user_id)
                : candidates[autocomplete_selection];
        if (!user) {
            cancel_autocomplete();
            return;
        }
        autocompleting = false;
        const text = deps.text_input.value;
        let end_text = text.substring(caret);
        if (end_text.length < 1) {
            end_text = ' ';
        }
        const prefix = text.substring(0, autocomplete_start) + user.name;
        const next_caret = prefix.length + 1;
        if (!cached_tags.includes(user.id)) {
            cached_tags.push(user.id);
        }
        deps.text_input.value = prefix + end_text;
        deps.text_input.selectionStart = deps.text_input.selectionEnd = next_caret;
        update_autocomplete(null);
        deps.text_input.focus();
    };
    const cancel_voice_note = (): void => {
        if (active_voice_recording) {
            active_voice_recording.cancel();
            active_voice_recording = null;
        }
        deps.voice_record_bar.style.display = 'none';
        deps.text_input.style.display = '';
        deps.voice_record_btn.style.display = '';
        deps.text_send_btn.title = 'Send Message';
        deps.text_send_btn.alt = 'Send Message';
        deps.text_input.focus();
    };
    const begin_voice_note = async (): Promise<void> => {
        if (active_voice_recording) {
            return;
        }
        const settings = deps.app.get_settings();
        const audio_constraints: MediaTrackConstraints = {
            sampleSize: 16,
            channelCount: 1,
            echoCancellation: settings.audio_echo_cancel,
            noiseSuppression: settings.audio_noise_suppress,
            deviceId:
                settings.audio_device &&
                    settings.audio_device !== 'none' &&
                    settings.audio_device !== 'undefined'
                    ? { exact: settings.audio_device }
                    : undefined,
        };
        deps.text_input.style.display = 'none';
        deps.voice_record_btn.style.display = 'none';
        deps.voice_record_bar.style.display = 'flex';
        deps.voice_record_timer.textContent = '0:00';
        deps.text_send_btn.title = 'Send Voice Note';
        deps.text_send_btn.alt = 'Send Voice Note';
        try {
            active_voice_recording = await start_voice_note_recording(
                audio_constraints,
                (elapsed) => {
                    deps.voice_record_timer.textContent =
                        format_media_duration(elapsed) || '0:00';
                },
            );
        } catch (err) {
            console.warn('Microphone access failed for voice note:', err);
            cancel_voice_note();
        }
    };
    const dispatch_outbound_message = (
        room_id: RoomUUID,
        message: v1_shared_message_ephemeral,
    ): void => {
        const req_id = `msg-${Date.now()}-${++batch_counter}`;
        pending_receipts.add(req_id);
        update_pending_indicator();
        void deps.client.dispatch({
            type: 'CLIENT_SEND_MESSAGE',
            room_id,
            message,
            req_id,
        });
        deps.on_message_submitted?.();
    };
    const submit_message = async (): Promise<void> => {
        const room = deps.client.get_current_view();
        if (!room) {
            return;
        }
        if (active_voice_recording) {
            const rec = active_voice_recording;
            active_voice_recording = null;
            deps.voice_record_bar.style.display = 'none';
            deps.text_input.style.display = '';
            deps.voice_record_btn.style.display = '';
            deps.text_send_btn.title = 'Send Message';
            deps.text_send_btn.alt = 'Send Message';
            const audio_file = await rec.stop_and_get_file();
            if (!audio_file) {
                return;
            }
            const replies = [...cached_replies];
            cached_replies.length = 0;
            render_reply_queue();
            const batch_id = `upload-${Date.now()}-${++batch_counter}`;
            pending_uploads.set(batch_id, {
                room_id: room.id,
                text: '',
                tags: [],
                replies,
            });
            update_pending_indicator();
            void deps.client.dispatch({
                type: 'CLIENT_UPLOAD_FILES',
                files: [audio_file],
                batch_id,
            });
            return;
        }
        const text = deps.text_input.value;
        const tags = cached_tags.filter((uid) => {
            const u = deps.client.get_user_by_id(uid);
            return u ? text.includes(`@${u.name}`) : true;
        });
        const replies = [...cached_replies];
        const upload_files = [...cached_file_uploads];
        if (upload_files.length === 0 && text.trim().length === 0 && replies.length === 0) {
            return;
        }
        deps.text_input.value = '';
        cached_tags.length = 0;
        cached_replies.length = 0;
        cached_file_uploads.length = 0;
        cancel_autocomplete();
        render_reply_queue();
        render_upload_queue();
        if (upload_files.length > 0) {
            const batch_id = `upload-${Date.now()}-${++batch_counter}`;
            pending_uploads.set(batch_id, {
                room_id: room.id,
                text,
                tags,
                replies,
            });
            update_pending_indicator();
            void deps.client.dispatch({
                type: 'CLIENT_UPLOAD_FILES',
                files: upload_files,
                batch_id,
            });
        } else {
            dispatch_outbound_message(room.id, {
                text,
                tags,
                url: [],
                attachment: [],
                reply: replies,
            });
        }
        deps.text_input.focus();
    };
    deps.text_input.oninput = (event: Event) => {
        const ievent = event as InputEvent;
        const caret = deps.text_input.selectionStart ?? 0;
        if (!autocompleting && ievent.inputType === 'insertText' && ievent.data === '@') {
            autocompleting = true;
            autocomplete_start = caret;
            autocomplete_selection = 0;
            update_autocomplete(deps.client.get_users_by_partial_name(''));
            return;
        }
        if (autocompleting && caret < autocomplete_start) {
            cancel_autocomplete();
            return;
        }
        if (autocompleting) {
            const so_far = deps.text_input.value.substring(autocomplete_start, caret);
            if (so_far.includes('\n')) {
                cancel_autocomplete();
                return;
            }
            const matches = deps.client.get_users_by_partial_name(so_far);
            if (autocomplete_selection >= matches.length) {
                autocomplete_selection = Math.max(0, matches.length - 1);
            }
            update_autocomplete(matches);
        }
    };
    deps.text_input.onkeydown = (event: KeyboardEvent) => {
        if (autocompleting) {
            const caret = deps.text_input.selectionStart ?? 0;
            const so_far = deps.text_input.value.substring(autocomplete_start, caret);
            const matches = deps.client.get_users_by_partial_name(so_far);
            if (event.key === 'Enter' || event.key === 'Tab') {
                if (matches.length > 0) {
                    event.preventDefault();
                    apply_autocomplete(null);
                    return;
                }
            }
            if (event.key === 'ArrowUp') {
                event.preventDefault();
                if (autocomplete_selection > 0) {
                    autocomplete_selection--;
                }
                update_autocomplete(matches);
                return;
            }
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                if (autocomplete_selection < matches.length - 1) {
                    autocomplete_selection++;
                }
                update_autocomplete(matches);
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                cancel_autocomplete();
                return;
            }
        }
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            void submit_message();
        }
    };
    deps.text_input.onpaste = (event: ClipboardEvent) => {
        if (attach_files(event.clipboardData?.files)) {
            event.preventDefault();
        }
    };
    deps.input_form.onsubmit = (e: Event) => {
        e.preventDefault();
        void submit_message();
    };
    deps.dnd_cancel.onclick = () => {
        cached_file_uploads.length = 0;
        render_upload_queue();
    };
    deps.voice_record_btn.onclick = () => {
        void begin_voice_note();
    };
    deps.voice_record_cancel.onclick = () => {
        cancel_voice_note();
    };
    const handle_dragover = (event: DragEvent) => {
        event.preventDefault();
    };
    const handle_drop = (event: DragEvent) => {
        if (attach_files(event.dataTransfer?.files)) {
            event.preventDefault();
        }
    };
    deps.drop_target.addEventListener('dragover', handle_dragover);
    deps.drop_target.addEventListener('drop', handle_drop);
    const unsubs = [
        deps.client.on('client:upload_batch_complete', ({ batch_id, uploaded, failed }) => {
            const batch = pending_uploads.get(batch_id);
            if (!batch) {
                return;
            }
            pending_uploads.delete(batch_id);
            update_pending_indicator();
            const attachment_paths = uploaded.map((u) => u.path);
            const has_payload =
                attachment_paths.length > 0 ||
                batch.text.trim().length > 0 ||
                batch.replies.length > 0;
            if (has_payload) {
                dispatch_outbound_message(batch.room_id, {
                    text: batch.text,
                    tags: batch.tags,
                    url: [],
                    attachment: attachment_paths,
                    reply: batch.replies,
                });
            }
            if (failed.length > 0 && !has_payload) {
                cached_file_uploads.push(...failed);
                render_upload_queue();
            }
        }),
        deps.client.on('client:message_receipt', ({ req_id }) => {
            if (pending_receipts.delete(req_id)) {
                update_pending_indicator();
            }
        }),
        deps.client.on('client:warning', ({ req_id }) => {
            if (req_id && pending_receipts.delete(req_id)) {
                update_pending_indicator();
            }
        }),
        deps.client.on('client:user_avatar_changed', ({ user_id, src, is_fallback }) => {
            for (const container of [deps.reply_queue, deps.autocomplete_box]) {
                const imgs = container.querySelectorAll<HTMLImageElement>(
                    `img[data-avatar-user-id="${user_id}"]`,
                );
                for (const img of imgs) {
                    img.src = src;
                    if (is_fallback) {
                        img.dataset.src = 'avatar.svg';
                    } else {
                        delete img.dataset.src;
                    }
                }
            }
        }),
    ];

    return {
        add_reply,
        remove_reply,
        has_active_reply: () => cached_replies.length > 0,
        dispose: () => {
            for (const u of unsubs) u();
            deps.drop_target.removeEventListener('dragover', handle_dragover);
            deps.drop_target.removeEventListener('drop', handle_drop);
            cancel_voice_note();
            pending_uploads.clear();
            pending_receipts.clear();
        },
    };
}