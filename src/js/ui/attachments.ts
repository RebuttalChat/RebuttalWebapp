import type { v1_shared_upload } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_attachment_file from '../../templates/client-attachment-file.html';
import client_template_attachment_img from '../../templates/client-attachment-image.html';
import client_template_fullscreen_image from '../../templates/client-fullscreen-image.html';
import client_template_fullscreen_video from '../../templates/client-fullscreen-video.html';
import { create_inline_audio_player, format_media_duration } from '../audio_player';
import { hydrate_template } from './dom';
import { open_fullscreen_media } from './fullscreen';
import { resolve_asset_url } from '../client/client_engine';


export function render_message_attachments(
    container: HTMLElement,
    attachments: readonly v1_shared_upload[] | undefined,
    hostname: URL,
    is_electron: boolean,
): void {
    const list = attachments ?? [];
    if (list.length === 0) {
        container.replaceChildren();
        container.style.display = 'none';
        return;
    }

    const existing_players = new Map<string, HTMLElement>();
    for (const el of Array.from(container.querySelectorAll<HTMLElement>('.message-attachment-audio'))) {
        const audio_url = el.dataset.audioUrl;
        if (audio_url) {
            existing_players.set(audio_url, el);
        }
    }

    container.replaceChildren();
    container.style.display = 'flex';

    for (const att of list) {
        const full_url = resolve_asset_url(hostname, is_electron, att.path);
        const thumb_url = att.thumbnail
            ? resolve_asset_url(hostname, is_electron, att.thumbnail)
            : '';
        const label = att.file_name;
        const mime = att.mime_type;

        if (mime.startsWith('image/')) {
            const { root } = hydrate_template(client_template_attachment_img, {
                src: thumb_url || full_url,
                label,
            });
            root.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                const { root: fs_img } = hydrate_template(client_template_fullscreen_image, {
                    src: full_url,
                    label,
                });
                fs_img.onclick = (ev: MouseEvent) => ev.stopPropagation();
                open_fullscreen_media(fs_img);
            };
            container.appendChild(root);
        } else if (mime.startsWith('video/')) {
            const card = document.createElement('div');
            card.className = 'message-attachment-video';
            card.title = `Play ${label}`;

            if (thumb_url) {
                const img = document.createElement('img');
                img.className = 'message-attachment-video-thumb';
                img.src = thumb_url;
                img.alt = label;
                card.appendChild(img);
            } else {
                const placeholder = document.createElement('div');
                placeholder.className = 'message-attachment-video-placeholder';
                const name_span = document.createElement('span');
                name_span.className = 'message-attachment-filename';
                name_span.textContent = label;
                placeholder.appendChild(name_span);
                card.appendChild(placeholder);
            }

            const badge = document.createElement('span');
            badge.className = 'message-attachment-play-badge';
            const dur = format_media_duration(att.duration);
            badge.textContent = dur ? `▶ ${dur}` : '▶';
            card.appendChild(badge);

            card.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                const { root: fs_root } = hydrate_template(client_template_fullscreen_video, {
                    src: full_url,
                });
                const video_el =
                    fs_root instanceof HTMLVideoElement
                        ? fs_root
                        : fs_root.querySelector('video');
                fs_root.onclick = (ev: MouseEvent) => ev.stopPropagation();
                open_fullscreen_media(fs_root, () => {
                    if (video_el) {
                        video_el.pause();
                        video_el.removeAttribute('src');
                        video_el.load();
                    }
                });
            };
            container.appendChild(card);
        } else if (mime.startsWith('audio/')) {
            let player = existing_players.get(full_url);
            if (!player) {
                player = create_inline_audio_player(full_url, att.duration);
                player.dataset.audioUrl = full_url;
            }
            container.appendChild(player);
        } else {
            const { root } = hydrate_template(client_template_attachment_file, {
                url: full_url,
                label,
            });
            root.onclick = (e: MouseEvent) => e.stopPropagation();
            container.appendChild(root);
        }
    }
}
