// Pushes rebuttal_app and ipc into global scope to allow us to avoid the type checker complaints
import { AppEngine } from "./app/types.ts";
import { RebuttalApp } from "./types.ts";
import { VoiceEngine } from "./voice/types.ts";
export { };
declare global {
  interface Window {
    ipc?: {
      send: (channel: string, data: unknown) => void;
      recv: (channel: string, func: (...args: unknown[]) => void) => void;
      invoke: <T = unknown>(channel: string, ...args: unknown[]) => Promise<T>;
    };
    rebuttal_app: RebuttalApp | { app: AppEngine, voice: VoiceEngine };
  }
}
