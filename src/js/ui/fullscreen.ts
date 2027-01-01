let active_dismiss: (() => void) | null = null;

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
    const popup = document.getElementById('fullscreen-video-popup-container');
    if (!popup) {
        return;
    }

    close_fullscreen_media();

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
        popup.style.display = 'none';
        popup.onclick = null;
    };

    active_dismiss = dismiss;
    window.addEventListener('keydown', on_key_down);

    popup.replaceChildren(element);
    popup.style.display = 'flex';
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
}
