import template_fullscreen_popup from '../../templates/fullscreen-popup.html';
import { hydrate_template, type SingleSlot } from './dom';

let fullscreen_slot: SingleSlot | null = null;
let active_dismiss: (() => void) | null = null;

export function bind_fullscreen_slot(slot: SingleSlot | null): void {
    close_fullscreen_media();
    fullscreen_slot = slot;
}

export function close_fullscreen_media(): void {
    if (active_dismiss) {
        const fn = active_dismiss;
        active_dismiss = null;
        fn();
    }
}

export function open_fullscreen_media(
    element: HTMLElement,
    on_close?: () => void,
): void {
    if (!fullscreen_slot) {
        return;
    }

    close_fullscreen_media();

    const { root: popup } = hydrate_template(template_fullscreen_popup, {});

    if (element instanceof HTMLVideoElement) {
        element.classList.add('fullscreen-video');
    } else if (element instanceof HTMLImageElement) {
        element.classList.add('fullscreen-image');
    }

    const on_key_down = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
            ev.preventDefault();
            close_fullscreen_media();
        }
    };

    const dismiss = () => {
        window.removeEventListener('keydown', on_key_down);
        on_close?.();
        popup.replaceChildren();
        popup.onclick = null;
        fullscreen_slot?.clear();
    };

    active_dismiss = dismiss;
    window.addEventListener('keydown', on_key_down);

    popup.appendChild(element);
    popup.onclick = (e: MouseEvent) => {
        if (e.target === popup || e.target instanceof HTMLImageElement) {
            close_fullscreen_media();
        }
    };

    const close_btn = popup.querySelector<HTMLElement>('.close');
    if (close_btn) {
        close_btn.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            close_fullscreen_media();
        };
    }

    fullscreen_slot.mount(popup);
}
