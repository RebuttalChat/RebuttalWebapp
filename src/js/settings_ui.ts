import { type RebuttalApp, type Theme } from './types';

function set_custom_select_value(
    wrapper_id: string,
    value: string,
    fallback_label?: string,
): void {
    const wrapper = document.getElementById(wrapper_id);
    if (!wrapper) return;
    const trigger_span = wrapper.querySelector('.custom-select__trigger span');
    const options = wrapper.querySelectorAll<HTMLElement>('.custom-option');

    let matched_label: string | null = null;
    for (const opt of options) {
        const is_match = opt.dataset.value === value;
        opt.classList.toggle('selected', is_match);
        if (is_match) {
            matched_label = opt.textContent ?? value;
        }
    }
    if (trigger_span) {
        trigger_span.textContent = matched_label ?? fallback_label ?? value;
    }
}

function wire_custom_select(
    wrapper_id: string,
    on_select: (value: string) => void,
): void {
    const wrapper = document.getElementById(wrapper_id);
    if (!wrapper) return;
    const select_box = wrapper.querySelector('.custom-select');
    const trigger = wrapper.querySelector<HTMLElement>('.custom-select__trigger');
    const options_container = wrapper.querySelector<HTMLElement>('.custom-options');
    if (!select_box || !trigger || !options_container) return;

    trigger.onclick = (e) => {
        e.stopPropagation();
        for (const other of document.querySelectorAll('.custom-select.open')) {
            if (other !== select_box) {
                other.classList.remove('open');
            }
        }
        select_box.classList.toggle('open');
    };

    options_container.onclick = (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const opt = target.closest<HTMLElement>('.custom-option');
        if (!opt) return;
        const val = opt.dataset.value ?? '';
        set_custom_select_value(wrapper_id, val, opt.textContent ?? val);
        select_box.classList.remove('open');
        on_select(val);
    };
}

function populate_select_options(
    list_id: string,
    items: { value: string; label: string }[],
): void {
    const container = document.getElementById(list_id);
    if (!container) return;
    container.innerHTML = '';
    for (const item of items) {
        const span = document.createElement('span');
        span.className = 'custom-option';
        span.dataset.value = item.value;
        span.textContent = item.label;
        container.appendChild(span);
    }
}

export function init_settings_ui(app: RebuttalApp, settings_btn: HTMLElement, themes: Theme[]): void {
    const settings = app.get_settings();
    const popup = document.getElementById('popupsettings');
    const close_btn = document.getElementById('settingsclose');
    if (!popup || !settings_btn) return;

    document.addEventListener('click', () => {
        for (const open_sel of document.querySelectorAll('.custom-select.open')) {
            open_sel.classList.remove('open');
        }
    });

    const tabs = popup.querySelectorAll<HTMLElement>('.settingstab');
    const panes = popup.querySelectorAll<HTMLElement>('.settingspane');
    const activate_tab = (target_pane_id: string): void => {
        for (const tab of tabs) {
            tab.classList.toggle('selected', tab.dataset.link === target_pane_id);
        }
        for (const pane of panes) {
            pane.style.display = pane.id === target_pane_id ? '' : 'none';
        }
    };
    for (const tab of tabs) {
        tab.onclick = () => {
            if (tab.dataset.link) {
                activate_tab(tab.dataset.link);
            }
        };
    }
    activate_tab('settingspaneappearance');

    populate_select_options(
        'settingsthemelist',
        themes.map((t) => ({ value: t.id, label: t.name })),
    );
    wire_custom_select('settingstheme', (theme_id) => {
        app.set_theme(theme_id);
    });
    wire_custom_select('settingsfont', (font_val) => {
        settings.set_font(font_val);
        document.body.style.fontFamily = font_val || '';
        app.sync_overlay();
    });

    const overlay_tab = document.getElementById('settingstaboverlay');
    const overlay_own_cb = document.getElementById('settingsoverlayshowownvideo') as HTMLInputElement | null;
    const overlay_font_slider = document.getElementById('settingsoverlayfontsize') as HTMLInputElement | null;
    const overlay_avatar_slider = document.getElementById('settingsoverlayavatarsize') as HTMLInputElement | null;
    const overlay_videos_slider = document.getElementById('settingsoverlaymaxvideos') as HTMLInputElement | null;

    if (app.is_running_in_electron() && overlay_tab) {
        overlay_tab.style.display = '';

        populate_select_options('settingsoverlaythemelist', [
            { value: 'client', label: 'Use Client Theme' },
            ...themes.map((t) => ({ value: t.id, label: t.name })),
        ]);

        wire_custom_select('settingsoverlayposition', (val) => {
            settings.set_overlay_position(val as import('./overlay-types').OverlayPosition);
            app.sync_overlay();
        });
        wire_custom_select('settingsoverlaytheme', (val) => {
            settings.set_overlay_theme(val);
            app.sync_overlay();
        });
        wire_custom_select('settingsoverlayfont', (val) => {
            settings.set_overlay_font(val);
            app.sync_overlay();
        });

        if (overlay_font_slider) {
            overlay_font_slider.oninput = () => {
                const v = parseInt(overlay_font_slider.value, 10);
                settings.set_overlay_font_size(v);
                const out = document.getElementById('settingsoverlayfontsizeoutput');
                if (out) out.textContent = `${v}px`;
                app.sync_overlay();
            };
        }
        if (overlay_avatar_slider) {
            overlay_avatar_slider.oninput = () => {
                const v = parseInt(overlay_avatar_slider.value, 10);
                settings.set_overlay_avatar_size(v);
                const out = document.getElementById('settingsoverlayavatarsizeoutput');
                if (out) out.textContent = `${v}px`;
                app.sync_overlay();
            };
        }
        if (overlay_videos_slider) {
            overlay_videos_slider.oninput = () => {
                const v = parseInt(overlay_videos_slider.value, 10);
                settings.set_overlay_max_videos(v);
                const out = document.getElementById('settingsoverlaymaxvideosoutput');
                if (out) out.textContent = `${v}`;
                app.sync_overlay();
            };
        }
        if (overlay_own_cb) {
            overlay_own_cb.onchange = () => {
                settings.set_overlay_show_own_video(overlay_own_cb.checked);
                app.sync_overlay();
            };
        }
    }

    const refresh_media_devices = async (): Promise<void> => {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const mics = [{ value: 'none', label: 'Default' }];
            const cams = [{ value: 'none', label: 'Default' }];
            const outs = [{ value: 'none', label: 'Default' }];

            for (const d of devices) {
                if (d.kind === 'audioinput') {
                    mics.push({
                        value: d.deviceId,
                        label: d.label || `Microphone (${d.deviceId.slice(0, 6)})`,
                    });
                } else if (d.kind === 'videoinput') {
                    cams.push({
                        value: d.deviceId,
                        label: d.label || `Camera (${d.deviceId.slice(0, 6)})`,
                    });
                } else if (d.kind === 'audiooutput') {
                    outs.push({
                        value: d.deviceId,
                        label: d.label || `Speaker (${d.deviceId.slice(0, 6)})`,
                    });
                }
            }

            populate_select_options('settingsmicdevicelist', mics);
            populate_select_options('settingscamdevicelist', cams);
            populate_select_options('settingsaudiolist', outs);

            set_custom_select_value('settingsmicdevice', settings.get_audio_device(), 'Default');
            set_custom_select_value('settingscamdevice', settings.get_camera_device(), 'Default');
            set_custom_select_value('settingsaudio', 'none', 'Default');
        } catch (err) {
            console.warn('Unable to enumerate media devices:', err);
        }
    };

    wire_custom_select('settingsmicdevice', (dev) => {
        settings.set_audio_device(dev);
        app.update_device_state();
    });
    wire_custom_select('settingscamdevice', (dev) => {
        settings.set_camera_device(dev);
        app.update_device_state();
    });
    wire_custom_select('settingsaudio', () => {
    });

    const noise_cb = document.getElementById('settingNoiseSupress') as HTMLInputElement | null;
    const echo_cb = document.getElementById('settingEchoCancellation') as HTMLInputElement | null;
    const voice_trig_cb = document.getElementById('settingVoiceTrigger') as HTMLInputElement | null;
    const flip_cb = document.getElementById('settingFlipWebcam') as HTMLInputElement | null;
    const blur_cb = document.getElementById('settingBlurWebcam') as HTMLInputElement | null;
    const hide_dupe_cb = document.getElementById(
        'settingsappearancehidedupename',
    ) as HTMLInputElement | null;

    if (noise_cb) {
        noise_cb.onchange = () => {
            settings.set_audio_noise_suppress(noise_cb.checked);
            app.update_device_state();
        };
    }
    if (echo_cb) {
        echo_cb.onchange = () => {
            settings.set_audio_echo_cancel(echo_cb.checked);
            app.update_device_state();
        };
    }
    if (voice_trig_cb) {
        voice_trig_cb.onchange = () => {
            settings.set_detect_talking(voice_trig_cb.checked);
        };
    }
    if (flip_cb) {
        flip_cb.onchange = () => {
            settings.set_webcam_flip(flip_cb.checked);
        };
    }
    if (blur_cb) {
        blur_cb.onchange = () => {
            settings.set_blur_user(blur_cb.checked);
        };
    }
    if (hide_dupe_cb) {
        hide_dupe_cb.onchange = () => {
            settings.set_hide_duplicate_name(hide_dupe_cb.checked);
            const active_id = app.get_active_tab();
            if (active_id) {
                app.get_client(active_id)?.populate_room();
            }
        };
    }

    const voice_vol_slider = document.getElementById(
        'settingsvoicetriggervolume',
    ) as HTMLInputElement | null;
    const voice_vol_out = document.getElementById('settingsvoicetriggervolumeoutput');
    if (voice_vol_slider) {
        voice_vol_slider.oninput = () => {
            const val = parseFloat(voice_vol_slider.value);
            settings.set_detect_talking_level(val);
            if (voice_vol_out) {
                voice_vol_out.textContent = `${Math.round(val * 100)}%`;
            }
        };
    }

    const sfx_slider = document.getElementById('settingssfxvolume') as HTMLInputElement | null;
    const sfx_out = document.getElementById('settingssfxvolumeoutput');
    if (sfx_slider) {
        sfx_slider.oninput = () => {
            const pct = parseFloat(sfx_slider.value);
            settings.set_sfx_volume(pct / 100);
            if (sfx_out) {
                sfx_out.textContent = `${Math.round(pct)}%`;
            }
        };
    }

    const bind_output_slider = (slider_id: string, out_id: string): void => {
        const slider = document.getElementById(slider_id) as HTMLInputElement | null;
        const out = document.getElementById(out_id);
        if (!slider || !out) return;
        const sync = () => {
            out.textContent = `${slider.value}${out.dataset.postfix ?? ''}`;
        };
        slider.oninput = sync;
        sync();
    };
    bind_output_slider('settingbitrate', 'settingbitrateoutput');
    bind_output_slider('settingsstreamresolution', 'settingsstreamresolutionoutput');
    bind_output_slider('settingsstreamrate', 'settingsstreamrateoutput');

    const sync_all_inputs = (): void => {
        set_custom_select_value('settingstheme', settings.get_theme());
        const saved_font = settings.get_font();
        if (saved_font) {
            set_custom_select_value('settingsfont', saved_font);
            document.body.style.fontFamily = saved_font;
        }
        if (noise_cb) noise_cb.checked = settings.get_audio_noise_suppress();
        if (echo_cb) echo_cb.checked = settings.get_audio_echo_cancel();
        if (voice_trig_cb) voice_trig_cb.checked = settings.get_detect_talking();
        if (flip_cb) flip_cb.checked = settings.get_webcam_flip();
        if (blur_cb) blur_cb.checked = settings.get_blur_user();
        if (hide_dupe_cb) hide_dupe_cb.checked = settings.get_hide_duplicate_name();
        if (voice_vol_slider) {
            const lvl = settings.get_detect_talking_level();
            voice_vol_slider.value = String(lvl);
            if (voice_vol_out) voice_vol_out.textContent = `${Math.round(lvl * 100)}%`;
        }
        if (sfx_slider) {
            const pct = Math.round(settings.get_sfx_volume() * 100);
            sfx_slider.value = String(pct);
            if (sfx_out) sfx_out.textContent = `${pct}%`;
        }

        if (app.is_running_in_electron()) {
            set_custom_select_value('settingsoverlayposition', settings.get_overlay_position());
            set_custom_select_value('settingsoverlaytheme', settings.get_overlay_theme(), 'Use Client Theme');
            set_custom_select_value('settingsoverlayfont', settings.get_overlay_font(), 'Use Client Font');
            if (overlay_font_slider) {
                const fs = settings.get_overlay_font_size();
                overlay_font_slider.value = String(fs);
                const out = document.getElementById('settingsoverlayfontsizeoutput');
                if (out) out.textContent = `${fs}px`;
            }
            if (overlay_avatar_slider) {
                const avs = settings.get_overlay_avatar_size();
                overlay_avatar_slider.value = String(avs);
                const out = document.getElementById('settingsoverlayavatarsizeoutput');
                if (out) out.textContent = `${avs}px`;
            }
            if (overlay_videos_slider) {
                const mv = settings.get_overlay_max_videos();
                overlay_videos_slider.value = String(mv);
                const out = document.getElementById('settingsoverlaymaxvideosoutput');
                if (out) out.textContent = `${mv}`;
            }
            if (overlay_own_cb) {
                overlay_own_cb.checked = settings.get_overlay_show_own_video();
            }
        }
    };
    settings_btn.onclick = () => {
        const is_open = popup.style.display !== 'none';
        if (is_open) {
            popup.style.display = 'none';
        } else {
            sync_all_inputs();
            void refresh_media_devices();
            popup.style.display = '';
        }
    };
    if (close_btn) {
        close_btn.onclick = () => {
            popup.style.display = 'none';
        };
    }
    popup.onclick = (e: MouseEvent) => {
        if (e.target === popup) {
            popup.style.display = 'none';
        }
    };

    const initial_font = settings.get_font();
    if (initial_font) {
        document.body.style.fontFamily = initial_font;
    }
}