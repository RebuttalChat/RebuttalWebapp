import type { v1_shared_reacts } from 'rebuttal-protocol/iface/v1/shared.iface';
import emoji_groups from 'unicode-emoji-json/data-by-group.json';
import template_emoji_picker from '../../../templates/local-window-emoji-picker.html';
import template_reactions_overview from '../../../templates/local-window-reactions-overview.html';
import type { ClientEngine } from '../../client/types';
import { hydrate_template } from '../dom';
import type { LocalWindowAction, WindowManager } from '../window_manager';

type EmojiPickerRefKey = 'search-input' | 'tabs-bar' | 'category-label' | 'grid';
type ReactionsOverviewRefKey = 'reactions-list';

const group_icons: Record<string, string> = {
    smileys_emotion: '😀',
    people_body: '👋',
    animals_nature: '🌿',
    food_drink: '🍕',
    travel_places: '🚀',
    activities: '⚽',
    objects: '💡',
    symbols: '❤️',
    flags: '🏁',
};

const skin_tones = ['\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];

function get_skin_variants(base_emoji: string): string[] {
    const parts = base_emoji.split('\u200D');
    const first = [...parts[0]].filter((ch) => ch !== '\uFE0F');
    if (first.length === 0) return [base_emoji];
    const head = first[0];
    const rest = first.slice(1).join('');
    const tail = parts.length > 1 ? '\u200D' + parts.slice(1).join('\u200D') : '';
    return [
        base_emoji,
        ...skin_tones.map((tone) => `${head}${tone}${rest}${tail}`),
    ];
}
export function open_emoji_picker_modal(
    wm: WindowManager,
    current_react: string | undefined,
    on_select: (emoji: string) => void,
): void {
    const { root: body, refs } = hydrate_template<EmojiPickerRefKey>(
        template_emoji_picker,
        {},
    );
    const search_input = refs['search-input'] as HTMLInputElement;
    const tabs_bar = refs['tabs-bar'];
    const category_label = refs['category-label'];
    const grid = refs.grid;

    const tab_buttons: HTMLButtonElement[] = [];
    let active_group_index = 0;

    let active_variant_popover: HTMLElement | null = null;
    const close_variant_popover = () => {
        if (active_variant_popover) {
            active_variant_popover.remove();
            active_variant_popover = null;
        }
    };

    const open_variant_popover = (anchor: HTMLElement, variants: string[]) => {
        close_variant_popover();
        const popover = document.createElement('div');
        popover.className = 'emoji-variant-popover';

        for (const variant of variants) {
            const vbtn = document.createElement('button');
            vbtn.type = 'button';
            vbtn.className = 'window-btn emoji-picker-btn';
            if (current_react === variant) {
                vbtn.classList.add('window-btn-suggested');
            }
            vbtn.textContent = variant;
            vbtn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                close_variant_popover();
                on_select(current_react === variant ? '' : variant);
                wm.hide_overlay();
            };
            popover.appendChild(vbtn);
        }

        body.style.position = 'relative';
        body.appendChild(popover);

        const body_rect = body.getBoundingClientRect();
        const btn_rect = anchor.getBoundingClientRect();
        const pop_rect = popover.getBoundingClientRect();

        const left = Math.max(
            4,
            Math.min(
                btn_rect.left - body_rect.left,
                body_rect.width - pop_rect.width - 4,
            ),
        );
        const top = Math.max(
            4,
            btn_rect.top - body_rect.top - pop_rect.height - 4,
        );
        popover.style.left = `${left}px`;
        popover.style.top = `${top}px`;
        active_variant_popover = popover;
    };

    body.addEventListener('click', () => close_variant_popover());
    grid.addEventListener('scroll', () => close_variant_popover());

    const render_emojis = (
        items: { emoji: string; name: string; skin_tone_support?: boolean }[],
        heading: string,
    ) => {
        close_variant_popover();
        category_label.textContent = heading;
        grid.replaceChildren();
        for (const item of items) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'window-btn emoji-picker-btn';
            btn.title = item.name;
            if (current_react === item.emoji) {
                btn.classList.add('window-btn-suggested');
            }
            btn.textContent = item.emoji;

            let long_press_timer: number | null = null;
            let long_press_triggered = false;

            if (item.skin_tone_support) {
                btn.classList.add('has-variants');
                const variants = get_skin_variants(item.emoji);

                btn.oncontextmenu = (e: MouseEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    open_variant_popover(btn, variants);
                };

                btn.onpointerdown = (e: PointerEvent) => {
                    if (e.button !== 0) return;
                    long_press_triggered = false;
                    long_press_timer = window.setTimeout(() => {
                        long_press_triggered = true;
                        open_variant_popover(btn, variants);
                    }, 420);
                };

                const clear_press = () => {
                    if (long_press_timer !== null) {
                        clearTimeout(long_press_timer);
                        long_press_timer = null;
                    }
                };
                btn.onpointerup = clear_press;
                btn.onpointerleave = clear_press;
                btn.onpointercancel = clear_press;
            }

            btn.onclick = (e: MouseEvent) => {
                if (long_press_triggered) {
                    e.preventDefault();
                    e.stopPropagation();
                    long_press_triggered = false;
                    return;
                }
                close_variant_popover();
                on_select(current_react === item.emoji ? '' : item.emoji);
                wm.hide_overlay();
            };
            grid.appendChild(btn);
        }
        grid.scrollTop = 0;
    };

    const render_block = (index: number) => {
        active_group_index = index;
        const group = emoji_groups[index];
        tab_buttons.forEach((btn, i) => {
            btn.classList.toggle('window-btn-suggested', i === index && search_input.value.trim() === '');
        });
        render_emojis(group.emojis, group.name);
    };

    emoji_groups.forEach((group, index) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'window-btn emoji-picker-tab';
        tab.title = group.name;
        tab.textContent = group_icons[group.slug] ?? group.emojis[0]?.emoji ?? '😀';
        tab.onclick = () => {
            search_input.value = '';
            render_block(index);
        };
        tab_buttons.push(tab);
        tabs_bar.appendChild(tab);
    });

    search_input.oninput = () => {
        const q = search_input.value.trim().toLowerCase();
        if (!q) {
            render_block(active_group_index);
            return;
        }
        tab_buttons.forEach((btn) => btn.classList.remove('window-btn-suggested'));
        const matches = emoji_groups
            .flatMap((g) => g.emojis)
            .filter((e) => e.name.toLowerCase().includes(q));
        render_emojis(matches, `Search results (${matches.length})`);
    };

    render_block(0);

    const actions: LocalWindowAction[] = [
        {
            label: 'Cancel',
            style: 'default',
            closeWindow: true,
            on_click: () => { },
        },
    ];
    if (current_react) {
        actions.unshift({
            label: `Remove (${current_react})`,
            style: 'destructive',
            closeWindow: true,
            on_click: () => on_select(''),
        });
    }

    wm.present_local({
        title: 'Add Reaction',
        width: 400,
        body,
        actions,
    });
    search_input.focus();
}

export function open_reactions_overview_modal(
    wm: WindowManager,
    client: ClientEngine,
    _theme: string,
    _is_electron: boolean,
    reacts: v1_shared_reacts,
): void {
    const { root: body } = hydrate_template<ReactionsOverviewRefKey>(
        template_reactions_overview,
        {},
    );

    const entries = Object.entries(reacts as Record<string, string>).filter(([, emoji]) => Boolean(emoji)); if (entries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'window-text window-text-caption';
        empty.textContent = 'No reactions yet.';
        body.appendChild(empty);
    } else {
        for (const [user_id, emoji] of entries) {
            const user = client.get_user_by_id(user_id);
            const row = document.createElement('div');
            row.className = 'window-row-between';

            const user_info = document.createElement('div');
            user_info.className = 'window-hstack';

            const av = client.get_user_avatar(user_id);
            const avatar = document.createElement('img');
            avatar.className = 'plugin-window-icon';
            avatar.style.borderRadius = '50%';
            avatar.src = av.src;
            if (av.is_fallback) {
                avatar.dataset.src = 'avatar.svg';
            }

            const name = document.createElement('span');
            name.className = 'window-text';
            name.textContent = user ? user.name : '[deleted user]';

            const react_badge = document.createElement('span');
            react_badge.className = 'window-text';
            react_badge.style.fontSize = '1.2em';
            react_badge.textContent = emoji;
            user_info.append(avatar, name);
            row.append(user_info, react_badge);
            body.appendChild(row);
        }
    }
    wm.present_local({
        title: `Reactions (${entries.length})`,
        width: 380,
        body,
        actions: [
            {
                label: 'Close',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
        ],
    });
}