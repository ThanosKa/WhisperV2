import type { SettingsService } from './settingsService';

let running: SettingsService | null = null;

/**
 * A stop-gap for Listen and its summary, which are still module-level singletons: the composition
 * root hands them the one `settingsService` it built here. Tickets 07-08 pass `settingsService` into
 * their factories and delete this file.
 */
export function provideLiveSettings(settingsService: SettingsService): void {
    running = settingsService;
}

/** The `settingsService` the composition root built. Throws before startup has built it. */
export function liveSettings(): SettingsService {
    if (!running) throw new Error('settingsService is not built yet');
    return running;
}
