export type EventListener<T> = (payload: T) => void;

export interface EventSource<TMap extends Record<string, unknown>> {
    on<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): () => void;
    off<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): void;
}

export class TypedEmitter<TMap extends Record<string, unknown>> implements EventSource<TMap> {
    private listeners = new Map<keyof TMap, Set<EventListener<unknown>>>();

    public on<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): () => void {
        let set = this.listeners.get(event);
        if (!set) {
            set = new Set();
            this.listeners.set(event, set);
        }
        set.add(listener as EventListener<unknown>);
        return () => this.off(event, listener);
    }

    public off<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): void {
        const set = this.listeners.get(event);
        if (!set) {
            return;
        }
        set.delete(listener as EventListener<unknown>);
        if (set.size === 0) {
            this.listeners.delete(event);
        }
    }

    public emit<K extends keyof TMap>(event: K, payload: TMap[K]): void {
        const set = this.listeners.get(event);
        if (!set) {
            return;
        }
        for (const listener of [...set]) {
            (listener as EventListener<TMap[K]>)(payload);
        }
    }

    public clear(): void {
        this.listeners.clear();
    }
}
