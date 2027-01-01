import type { AppEngine, AppSettingsSnapshot } from '../app/types';
import type { OverlayPosition } from '../overlay-types';
import type { Theme } from '../types';
import { collect_refs } from './dom';

export interface ClientSettingsViewDeps {
    app: AppEngine;
    popup_root: HTMLElement;
    open_btn: HTMLElement;
    is_electron: boolean;
    available_themes?: Theme[];
}

export interface ClientSettingsView {
    open(): void;
    close(): void;
    dispose(): void;
}

type SettingsRefKey =
    | 'popupsettings'
    | 'settings'
    | 'settingsclose'
    | 'settingstabappearance'
    | 'settingstabinput'
    | 'settingstaboutput'
    | 'settingstabstreaming'
    | 'settingstaboverlay'
    | 'settingspaneappearance'
    | 'settingspaneinput'
    | 'settingspaneoutput'
    | 'settingspanestreaming'
    | 'settingspaneoverlay'
    | 'settingsmicdevice'
    | 'settingsmicdevicelist'
    | 'settingNoiseSupress'
    | 'settingEchoCancellation'
    | 'settingbitrate'
    | 'settingbitrateoutput'
    | 'settingVoiceTrigger'
    | 'settingsvoicetriggervolume'
    | 'settingsvoicetriggervolumeoutput'
    | 'settingscamdevice'
    | 'settingscamdevicelist'
    | 'settingFlipWebcam'
    | 'settingBlurWebcam'
    | 'settingsaudio'
    | 'settingsaudiolist'
    | 'settingssfxvolume'
    | 'settingssfxvolumeoutput'
    | 'settingsstreamresolution'
    | 'settingsstreamresolutionoutput'
    | 'settingsstreamrate'
    | 'settingsstreamrateoutput'
    | 'settingstheme'
    | 'settingsthemelist'
    | 'settingsthememodeauto'
    | 'settingsthememodedark'
    | 'settingsthememodelight'
    | 'settingsfont'
    | 'settingsfontlist'
    | 'settingsappearancehidedupename'
    | 'settingsoverlayposition'
    | 'settingsoverlaypositionlist'
    | 'settingsoverlaytheme'
    | 'settingsoverlaythemelist'
    | 'settingsoverlayfont'
    | 'settingsoverlayfontlist'
    | 'settingsoverlayfontsize'
    | 'settingsoverlayfontsizeoutput'
    | 'settingsoverlayavatarsize'
    | 'settingsoverlayavatarsizeoutput'
    | 'settingsoverlaymaxvideos'
    | 'settingsoverlaymaxvideosoutput'
    | 'settingsoverlayshowownvideo';

export function mount_client_settings_view(deps: ClientSettingsViewDeps): ClientSettingsView {
    const refs = collect_refs<SettingsRefKey>(deps.popup_root);

    const tabs: Array<{ tab: HTMLElement; pane: HTMLElement }> = [
        { tab: refs.settingstabappearance, pane: refs.settingspaneappearance },
        { tab: refs.settingstabinput, pane: refs.settingspaneinput },
        { tab: refs.settingstaboutput, pane: refs.settingspaneoutput },
        { tab: refs.settingstabstreaming, pane: refs.settingspanestreaming },
        { tab: refs.settingstaboverlay, pane: refs.settingspaneoverlay },
    ];

    refs.settingstaboverlay.style.display = deps.is_electron ? '' : 'none';

    const select_tab = (target_pane: HTMLElement): void => {
        for (const { tab, pane } of tabs) {
            const active = pane === target_pane;
            pane.style.display = active ? '' : 'none';
            tab.classList.toggle('selected', active);
        }
    };

    for (const { tab, pane } of tabs) {
        tab.onclick = () => select_tab(pane);
    }

    const patch_settings = (patch: Partial<AppSettingsSnapshot>): void => {
        void deps.app.dispatch({ type: 'APP_UPDATE_SETTINGS', patch });
    };

    const bind_custom_select = (
        wrapper: HTMLElement,
        options_list: HTMLElement,
        on_pick: (value: string) => void,
    ): {
        set_options: (items: Array<{ value: string; label: string }>, selected: string) => void;
        sync_selected: (selected: string) => void;
    } => {
        const select_box = wrapper.querySelector<HTMLElement>('.custom-select');
        const trigger_label = wrapper.querySelector<HTMLElement>('.custom-select__trigger span');

        if (select_box) {
            select_box.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                const was_open = select_box.classList.contains('open');
                for (const other of deps.popup_root.querySelectorAll('.custom-select.open')) {
                    other.classList.remove('open');
                }
                if (!was_open) {
                    select_box.classList.add('open');
                }
            };
        }

        const sync_selected = (selected: string): void => {
            let matched_label = selected;
            for (const opt of options_list.querySelectorAll<HTMLElement>('.custom-option')) {
                const is_match = opt.dataset.value === selected;
                opt.classList.toggle('selected', is_match);
                if (is_match) {
                    matched_label = opt.textContent ?? selected;
                }
            }
            if (trigger_label) {
                trigger_label.textContent = matched_label;
            }
        };

        const bind_option_clicks = (): void => {
            for (const opt of options_list.querySelectorAll<HTMLElement>('.custom-option')) {
                opt.onclick = (e: MouseEvent) => {
                    e.stopPropagation();
                    const val = opt.dataset.value ?? '';
                    select_box?.classList.remove('open');
                    sync_selected(val);
                    on_pick(val);
                };
            }
        };

        const set_options = (
            items: Array<{ value: string; label: string }>,
            selected: string,
        ): void => {
            options_list.replaceChildren();
            for (const item of items) {
                const span = document.createElement('span');
                span.className = 'custom-option';
                span.dataset.value = item.value;
                span.textContent = item.label;
                options_list.appendChild(span);
            }
            bind_option_clicks();
            sync_selected(selected);
        };

        bind_option_clicks();
        return { set_options, sync_selected };
    };

    const theme_select = bind_custom_select(refs.settingstheme, refs.settingsthemelist, (theme) => {
        patch_settings({ theme });
    });
    const mode_auto_radio = refs.settingsthememodeauto as HTMLInputElement;
    const mode_dark_radio = refs.settingsthememodedark as HTMLInputElement;
    const mode_light_radio = refs.settingsthememodelight as HTMLInputElement;
    console.log('[theme-debug] radios:', { mode_auto_radio, mode_dark_radio, mode_light_radio });
    mode_auto_radio.onchange = () => {
        console.log('[theme-debug] radio change: auto', mode_auto_radio.checked);
        if (mode_auto_radio.checked) patch_settings({ theme_mode: 'auto' });
    };
    mode_dark_radio.onchange = () => {
        console.log('[theme-debug] radio change: dark', mode_dark_radio.checked);
        if (mode_dark_radio.checked) patch_settings({ theme_mode: 'dark' });
    };
    mode_light_radio.onchange = () => {
        console.log('[theme-debug] radio change: light', mode_light_radio.checked);
        if (mode_light_radio.checked) patch_settings({ theme_mode: 'light' });
    };

    const font_select = bind_custom_select(refs.settingsfont, refs.settingsfontlist, (font) => {
        patch_settings({ font });
    });
    const mic_select = bind_custom_select(
        refs.settingsmicdevice,
        refs.settingsmicdevicelist,
        (audio_device) => {
            patch_settings({ audio_device });
        },
    );
    const cam_select = bind_custom_select(
        refs.settingscamdevice,
        refs.settingscamdevicelist,
        (camera_device) => {
            patch_settings({ camera_device });
        },
    );
    const out_select = bind_custom_select(
        refs.settingsaudio,
        refs.settingsaudiolist,
        (sound_output) => {
            patch_settings({ sound_output });
        },
    );
    const overlay_pos_select = bind_custom_select(
        refs.settingsoverlayposition,
        refs.settingsoverlaypositionlist,
        (val) => {
            patch_settings({ overlay_position: val as OverlayPosition });
        },
    );
    const overlay_theme_select = bind_custom_select(
        refs.settingsoverlaytheme,
        refs.settingsoverlaythemelist,
        (overlay_theme) => {
            patch_settings({ overlay_theme });
        },
    );
    const overlay_font_select = bind_custom_select(
        refs.settingsoverlayfont,
        refs.settingsoverlayfontlist,
        (overlay_font) => {
            patch_settings({ overlay_font });
        },
    );

    const apply_theme_lists = (list: Theme[]): void => {
        const cur = deps.app.get_settings();
        theme_select.set_options(
            list.map((t) => ({ value: t.id, label: t.name })),
            cur.theme,
        );
        overlay_theme_select.set_options(
            [
                { value: 'client', label: 'Use Client Theme' },
                ...list.map((t) => ({ value: t.id, label: t.name })),
            ],
            cur.overlay_theme,
        );
    };

    const built_in_themes: Theme[] = [
        {
            id: 'accounting',
            name: 'Accounting department',
            description: 'A straightforward theme for those with no joy left in their lives',
        },
        {
            id: 'aspiringwebdev',
            name: 'Aspiring WebDev',
            description:
                'A theme as dark as your prospects of releasing a hit new Web App and become an overnight billionaire',
        },
        {
            id: 'bubblegum',
            name: 'Bubblegum (default)',
            description: 'A light hearted theme for those with a weak disposition',
        },
    ];
    apply_theme_lists(deps.available_themes ?? built_in_themes);

    const bind_slider = (
        input: HTMLInputElement,
        output: HTMLElement,
        on_change: (num: number) => void,
    ): ((num: number) => void) => {
        const postfix = output.dataset.postfix ?? '';
        const render_val = (num: number): void => {
            input.value = String(num);
            output.textContent = `${num}${postfix}`;
        };
        input.oninput = () => {
            const num = Number(input.value);
            output.textContent = `${num}${postfix}`;
            on_change(num);
        };
        return render_val;
    };

    const sync_bitrate = bind_slider(
        refs.settingbitrate as HTMLInputElement,
        refs.settingbitrateoutput,
        (audio_bitrate) => patch_settings({ audio_bitrate }),
    );
    const sync_stream_res = bind_slider(
        refs.settingsstreamresolution as HTMLInputElement,
        refs.settingsstreamresolutionoutput,
        (stream_resolution) => patch_settings({ stream_resolution }),
    );
    const sync_stream_fps = bind_slider(
        refs.settingsstreamrate as HTMLInputElement,
        refs.settingsstreamrateoutput,
        (stream_fps) => patch_settings({ stream_fps }),
    );
    const sync_overlay_font_size = bind_slider(
        refs.settingsoverlayfontsize as HTMLInputElement,
        refs.settingsoverlayfontsizeoutput,
        (overlay_font_size) => patch_settings({ overlay_font_size }),
    );
    const sync_overlay_avatar_size = bind_slider(
        refs.settingsoverlayavatarsize as HTMLInputElement,
        refs.settingsoverlayavatarsizeoutput,
        (overlay_avatar_size) => patch_settings({ overlay_avatar_size }),
    );
    const sync_overlay_max_videos = bind_slider(
        refs.settingsoverlaymaxvideos as HTMLInputElement,
        refs.settingsoverlaymaxvideosoutput,
        (overlay_max_videos) => patch_settings({ overlay_max_videos }),
    );
    const voice_trig_input = refs.settingsvoicetriggervolume as HTMLInputElement;
    const voice_trig_out = refs.settingsvoicetriggervolumeoutput;
    voice_trig_input.oninput = () => {
        const val = parseFloat(voice_trig_input.value);
        voice_trig_out.textContent = `${Math.round(val * 100)}%`;
        patch_settings({ detect_talking_level: val });
    };
    const sync_voice_thresh = (val: number): void => {
        voice_trig_input.value = String(val);
        voice_trig_out.textContent = `${Math.round(val * 100)}%`;
    };
    const sfx_input = refs.settingssfxvolume as HTMLInputElement;
    const sfx_out = refs.settingssfxvolumeoutput;
    sfx_input.oninput = () => {
        const pct = parseFloat(sfx_input.value);
        sfx_out.textContent = `${Math.round(pct)}%`;
        patch_settings({ sfx_volume: pct / 100 });
    };
    const sync_sfx_vol = (vol: number): void => {
        const pct = Math.round(vol * 100);
        sfx_input.value = String(pct);
        sfx_out.textContent = `${pct}%`;
    };
    const noise_cb = refs.settingNoiseSupress as HTMLInputElement;
    const echo_cb = refs.settingEchoCancellation as HTMLInputElement;
    const vad_cb = refs.settingVoiceTrigger as HTMLInputElement;
    const flip_cb = refs.settingFlipWebcam as HTMLInputElement;
    const blur_cb = refs.settingBlurWebcam as HTMLInputElement;
    const dup_cb = refs.settingsappearancehidedupename as HTMLInputElement;
    const own_vid_cb = refs.settingsoverlayshowownvideo as HTMLInputElement;
    noise_cb.onchange = () => patch_settings({ audio_noise_suppress: noise_cb.checked });
    echo_cb.onchange = () => patch_settings({ audio_echo_cancel: echo_cb.checked });
    vad_cb.onchange = () => patch_settings({ detect_talking: vad_cb.checked });
    flip_cb.onchange = () => patch_settings({ webcam_flip: flip_cb.checked });
    blur_cb.onchange = () => patch_settings({ blur_user: blur_cb.checked });
    dup_cb.onchange = () => patch_settings({ hide_duplicate_name: dup_cb.checked });
    own_vid_cb.onchange = () => patch_settings({ overlay_show_own_video: own_vid_cb.checked });
    const refresh_media_devices = async (): Promise<void> => {
        if (!navigator.mediaDevices?.enumerateDevices) {
            return;
        }
        try {
            const list = await navigator.mediaDevices.enumerateDevices();
            const cur = deps.app.get_settings();
            const mics = [
                { value: 'none', label: 'Default' },
                ...list
                    .filter((d) => d.kind === 'audioinput' && d.deviceId)
                    .map((d) => ({
                        value: d.deviceId,
                        label: d.label || `Microphone(${d.deviceId.slice(0, 6)})`,
                    })),
            ];
            const cams = [
                { value: 'none', label: 'Default' },
                ...list
                    .filter((d) => d.kind === 'videoinput' && d.deviceId)
                    .map((d) => ({
                        value: d.deviceId,
                        label: d.label || `Camera(${d.deviceId.slice(0, 6)})`,
                    })),
            ];
            const outs = [
                { value: 'none', label: 'Default' },
                ...list
                    .filter((d) => d.kind === 'audiooutput' && d.deviceId)
                    .map((d) => ({
                        value: d.deviceId,
                        label: d.label || `Speaker(${d.deviceId.slice(0, 6)})`,
                    })),
            ];
            mic_select.set_options(mics, cur.audio_device);
            cam_select.set_options(cams, cur.camera_device);
            out_select.set_options(outs, cur.sound_output);
        } catch {
            // ignore permission errors before getUserMedia
        }
    };
    const sync_all_controls = (s: AppSettingsSnapshot): void => {
        theme_select.sync_selected(s.theme);
        mode_auto_radio.checked = s.theme_mode === 'auto';
        mode_dark_radio.checked = s.theme_mode === 'dark';
        mode_light_radio.checked = s.theme_mode === 'light';
        font_select.sync_selected(s.font ?? 'serif');
        mic_select.sync_selected(s.audio_device);
        cam_select.sync_selected(s.camera_device);
        out_select.sync_selected(s.sound_output);
        overlay_pos_select.sync_selected(s.overlay_position);
        overlay_theme_select.sync_selected(s.overlay_theme);
        overlay_font_select.sync_selected(s.overlay_font);
        noise_cb.checked = s.audio_noise_suppress;
        echo_cb.checked = s.audio_echo_cancel;
        vad_cb.checked = s.detect_talking;
        flip_cb.checked = s.webcam_flip;
        blur_cb.checked = s.blur_user;
        dup_cb.checked = s.hide_duplicate_name;
        own_vid_cb.checked = s.overlay_show_own_video;
        sync_bitrate(s.audio_bitrate);
        sync_voice_thresh(s.detect_talking_level);
        sync_sfx_vol(s.sfx_volume);
        sync_stream_res(s.stream_resolution);
        sync_stream_fps(s.stream_fps);
        sync_overlay_font_size(s.overlay_font_size);
        sync_overlay_avatar_size(s.overlay_avatar_size);
        sync_overlay_max_videos(s.overlay_max_videos);
        document.body.style.fontFamily = s.font ?? '';
        let font_style = document.getElementById('rebuttal-font-override') as HTMLStyleElement | null;
        if (s.font) {
            if (!font_style) {
                font_style = document.createElement('style');
                font_style.id = 'rebuttal-font-override';
                document.head.appendChild(font_style);
            }
            font_style.textContent = `body, .app, input, textarea, button, select { font-family: ${s.font} !important; }`;
        } else if (font_style) {
            font_style.remove();
        }
    };

    const open = (): void => {
        sync_all_controls(deps.app.get_settings());
        select_tab(refs.settingspaneappearance);
        deps.popup_root.style.display = '';
        void refresh_media_devices();
    };
    const close = (): void => {
        deps.popup_root.style.display = 'none';
    };
    deps.open_btn.onclick = () => {
        if (deps.popup_root.style.display === 'none') {
            open();
        } else {
            close();
        }
    };
    refs.settingsclose.onclick = close;
    deps.popup_root.onclick = (e: MouseEvent) => {
        if (e.target === deps.popup_root) {
            close();
        }
        for (const other of deps.popup_root.querySelectorAll('.custom-select.open')) {
            other.classList.remove('open');
        }
    };
    const unsub = deps.app.on('app:settings_changed', ({ settings }) => {
        sync_all_controls(settings);
    });
    sync_all_controls(deps.app.get_settings());
    return {
        open,
        close,
        dispose: () => {
            unsub();
        },
    };
}