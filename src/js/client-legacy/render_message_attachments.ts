import { v1_shared_message_real } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_fullscreen_image from '../../templates/client-fullscreen-image.html';
import client_template_attachment_image from '../../templates/client-attachment-image.html';
import client_template_fullscreen_video from '../../templates/client-fullscreen-video.html';
import client_template_attachment_file from '../../templates/client-attachment-file.html';

import { FullscreenType, RebuttalClientInternal } from '../types';
import { resolve_asset_url } from '../client_helpers';
import { create_inline_audio_player, format_media_duration } from '../audio_player';

export function render_message_attachments(
    client: RebuttalClientInternal,
    container: HTMLDivElement | undefined,
    message: v1_shared_message_real,
): void {
    if (!container) {
        return;
    }

    const is_electron = client.get_app().is_running_in_electron();
    const existing_players = new Map<string, HTMLElement>();
    for (const el of container.querySelectorAll<HTMLElement>('.message-attachment-audio[data-audio-url]')) {
        if (el.dataset.audioUrl) {
            existing_players.set(el.dataset.audioUrl, el);
        }
    }

    container.replaceChildren();
    if (!message.attachment || message.attachment.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'flex';
    for (const att of message.attachment) {
        const full_url = resolve_asset_url(client.hostname, is_electron, att.path);
        const thumb_url = att.thumbnail
            ? resolve_asset_url(client.hostname, is_electron, att.thumbnail)
            : '';
        const mime = att.mime_type;
        const label = att.file_name || 'Attachment';

        if (mime.startsWith('image/')) {
            const img = <HTMLImageElement>client.reconstitute(
                client_template_attachment_image,
                { src: thumb_url || full_url, label },
            );
            img.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                const fs_img = <HTMLImageElement>client.reconstitute(
                    client_template_fullscreen_image,
                    { src: full_url, label },
                );
                client.get_app().set_fullscreen_element(fs_img, {
                    type: FullscreenType.IMAGE,
                });
            };
            container.appendChild(img);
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
                const fs_video = <HTMLVideoElement>client.reconstitute(
                    client_template_fullscreen_video,
                    { src: full_url },
                );
                fs_video.onclick = (ev) => ev.stopPropagation();
                client.get_app().set_fullscreen_element(fs_video, {
                    type: FullscreenType.IMAGE,
                    closed_callback: () => {
                        fs_video.pause();
                        fs_video.removeAttribute('src');
                        fs_video.load();
                    },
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
            const link = <HTMLAnchorElement>client.reconstitute(
                client_template_attachment_file,
                { url: full_url, label },
            );
            link.onclick = (e: MouseEvent) => e.stopPropagation();
            container.appendChild(link);
        }
    }
}

