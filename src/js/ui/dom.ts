export interface HydratedTemplate<K extends string = string> {
    root: HTMLElement;
    refs: Record<K, HTMLElement>;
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

export function hydrate_template<K extends string = string>(
    html: string,
    tokens: Record<string, string> = {},
): HydratedTemplate<K> {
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
    };
}
