export interface SingleSlot {
    readonly container: HTMLElement;
    mount(el: HTMLElement, dispose?: () => void): void;
    clear(): void;
}

export interface CollectionItemHandle<T> {
    root: HTMLElement;
    state: T;
    dispose?: () => void;
}

export interface CollectionSyncOptions {
    animate?: boolean;
    duration_ms?: number;
    easing?: string;
}

export interface CollectionSlot<K, T> {
    readonly container: HTMLElement;
    sync(
        items: readonly K[],
        get_key: (item: K) => string,
        create: (item: K) => CollectionItemHandle<T>,
        update?: (state: T, item: K) => void,
        options?: CollectionSyncOptions,
    ): void;
    get(key: string): T | undefined;
    values(): T[];
    clear(): void;
}

export interface HydratedTemplate<
    K extends string = string,
    S extends string = string,
    C extends string = string,
> {
    root: HTMLElement;
    refs: Record<K, HTMLElement>;
    slots: Record<S, SingleSlot>;
    collections: Record<C, CollectionSlot<unknown, unknown>>;
}

export function create_single_slot(container: HTMLElement): SingleSlot {
    let current_dispose: (() => void) | undefined;

    const clear = (): void => {
        if (current_dispose) {
            const fn = current_dispose;
            current_dispose = undefined;
            fn();
        }
        container.replaceChildren();
    };

    return {
        container,
        mount: (el: HTMLElement, dispose?: () => void) => {
            clear();
            current_dispose = dispose;
            container.appendChild(el);
        },
        clear,
    };
}

export function create_collection_slot<K, T>(container: HTMLElement): CollectionSlot<K, T> {
    const entries = new Map<string, CollectionItemHandle<T>>();

    const clear = (): void => {
        for (const entry of entries.values()) {
            entry.dispose?.();
            entry.root.remove();
        }
        entries.clear();
    };

    return {
        container,
        get: (key: string) => entries.get(key)?.state,
        values: () => [...entries.values()].map((e) => e.state),
        clear,
        sync: (items, get_key, create, update, options) => {
            const animate = Boolean(options?.animate);
            const first_rects = new Map<string, DOMRect>();
            if (animate) {
                for (const [key, entry] of entries.entries()) {
                    if (entry.root.isConnected) {
                        first_rects.set(key, entry.root.getBoundingClientRect());
                    }
                }
            }

            const next_keys = new Set<string>();
            const ordered_handles: Array<{ key: string; handle: CollectionItemHandle<T>; is_new: boolean }> = [];

            for (const item of items) {
                const key = get_key(item);
                next_keys.add(key);
                let handle = entries.get(key);
                let is_new = false;
                if (!handle) {
                    handle = create(item);
                    entries.set(key, handle);
                    is_new = true;
                }
                update?.(handle.state, item);
                ordered_handles.push({ key, handle, is_new });
            }

            for (const [key, handle] of [...entries.entries()]) {
                if (!next_keys.has(key)) {
                    handle.dispose?.();
                    handle.root.remove();
                    entries.delete(key);
                }
            }

            // Reorder minimally so unchanged prefixes keep focus/selection
            let cursor: ChildNode | null = container.firstChild;
            for (const { handle } of ordered_handles) {
                if (cursor === handle.root) {
                    cursor = cursor.nextSibling;
                } else {
                    container.insertBefore(handle.root, cursor);
                }
            }

            if (animate && first_rects.size > 0) {
                const duration = options?.duration_ms ?? 180;
                const easing = options?.easing ?? 'cubic-bezier(0.22, 1, 0.36, 1)';
                for (const { key, handle, is_new } of ordered_handles) {
                    if (is_new) continue;
                    const first = first_rects.get(key);
                    if (!first) continue;
                    const last = handle.root.getBoundingClientRect();
                    const dx = first.left - last.left;
                    const dy = first.top - last.top;
                    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;

                    handle.root.style.transition = 'none';
                    handle.root.style.transform = `translate(${dx}px, ${dy}px)`;
                    void handle.root.getBoundingClientRect();
                    handle.root.style.transition = `transform ${duration}ms ${easing}`;
                    handle.root.style.transform = '';
                }
            }
        },
    };
}


export function collect_slots<S extends string = string>(root: HTMLElement): Record<S, SingleSlot> {
    const slots = {} as Record<S, SingleSlot>;
    const nodes = [root, ...root.querySelectorAll<HTMLElement>('[data-slot]')];
    for (const el of nodes) {
        const key = el.dataset.slot;
        if (key) {
            slots[key as S] = create_single_slot(el);
        }
    }
    return slots;
}

export function collect_collections<C extends string = string>(
    root: HTMLElement,
): Record<C, CollectionSlot<unknown, unknown>> {
    const collections = {} as Record<C, CollectionSlot<unknown, unknown>>;
    const nodes = [root, ...root.querySelectorAll<HTMLElement>('[data-collection]')];
    for (const el of nodes) {
        const key = el.dataset.collection;
        if (key) {
            collections[key as C] = create_collection_slot(el);
        }
    }
    return collections;
}

export function collect_refs<K extends string = string>(
    root: HTMLElement,
    strip_prefix = '',
    strip_suffix = '',
): Record<K, HTMLElement> {
    const refs = {} as Record<K, HTMLElement>;
    const nodes = [root, ...root.querySelectorAll<HTMLElement>('[data-ref], [id]')];
    for (const el of nodes) {
        let key = el.dataset.ref || el.id;
        if (key && strip_prefix && key.startsWith(strip_prefix)) {
            key = key.slice(strip_prefix.length);
        }
        if (key && strip_suffix && key.endsWith(strip_suffix)) {
            key = key.slice(0, -strip_suffix.length);
        }
        if (key) {
            refs[key as K] = el;
        }
    }
    return refs;
}

export function hydrate_template<
    K extends string = string,
    S extends string = string,
    C extends string = string,
>(
    html: string,
    tokens: Record<string, string> = {},
): HydratedTemplate<K, S, C> {
    let rendered = html;
    for (const [key, value] of Object.entries(tokens)) {
        rendered = rendered.replaceAll(`{{${key}}}`, value);
    }

    const host = document.createElement('div');
    host.innerHTML = rendered.trim();
    const root = host.firstElementChild;
    if (!(root instanceof HTMLElement)) {
        throw new Error('Template did not produce a valid root HTMLElement');
    }

    const prefix = tokens.client ? `${tokens.client}-` : '';
    const suffix = tokens.userid ? `-${tokens.userid}` : '';
    return {
        root,
        refs: collect_refs<K>(root, prefix, suffix),
        slots: collect_slots<S>(root),
        collections: collect_collections<C>(root),
    };
}