import { useCallback, useEffect, useState } from 'react';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import type { DisplayList, Keybinds } from '@/shared/ipc-types';
import { accountLabel, accountOf, shortcutKeys, type Account } from './settings-state';

// The settings window: the account, the Stealth Mode switch, two shortcuts, the monitor list (only
// with more than one display), and the buttons. Main shows it while the pointer is over the header's
// settings button and keeps it open while the pointer is over the window (`cancelHide`); when the
// pointer leaves, main hides it (`hide`). Entering the window also refreshes the monitor list.

const SHORTCUT_NAMES = [
    { name: 'Show / Hide', action: 'toggleVisibility' },
    { name: 'Ask Anything', action: 'nextStep' },
] as const satisfies readonly { name: string; action: keyof Keybinds }[];

const NO_DISPLAYS: DisplayList = { currentDisplayId: null, displays: [] };

// The glass panel: the Lit `.settings-container`, with its `::before` shadow layer. The Lit CSS
// drew it on `content-box`, except this container, which set `border-box`.
const CONTAINER =
    'relative z-1000 box-border flex w-60 max-h-[max(calc(var(--spacing)*75),100vh)] cursor-default flex-col overflow-y-auto rounded-lg border border-white-a40 bg-black-a80 p-3 font-sans text-foreground backdrop-blur-[12px] select-none ' +
    '[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-xs [&::-webkit-scrollbar-thumb]:bg-white-a20 [&::-webkit-scrollbar-thumb:hover]:bg-white-a30 [&::-webkit-scrollbar-track]:rounded-xs [&::-webkit-scrollbar-track]:bg-white-a5 ' +
    "before:absolute before:inset-0 before:-z-10 before:size-full before:rounded-xl before:bg-black-a15 before:shadow-card before:blur-[10px] before:content-['']";

const BUTTON =
    'flex cursor-pointer items-center justify-center rounded-sm border px-2.5 py-1.25 font-sans text-caption font-normal whitespace-nowrap text-foreground transition-all active:translate-y-px';
const BUTTON_PLAIN = `${BUTTON} border-border bg-white-a5 hover:border-white-a20 hover:bg-border`;
const BUTTON_PRIMARY = `${BUTTON} border-blue-500-a60 bg-blue-500-a50 font-semibold hover:border-blue-500-a75 hover:bg-blue-500-a65`;

const SHORTCUT_KEY =
    'box-content flex h-4 min-w-4 items-center justify-center rounded-sm bg-white-a5 px-2 py-0.5 text-label leading-none font-medium text-foreground transition-all hover:bg-border';

const isMac = navigator.userAgent.includes('Mac');

export function Settings() {
    const [loading, setLoading] = useState(true);
    const [account, setAccount] = useState<Account>({ kind: 'signed-out' });
    const [contentProtection, setContentProtection] = useState(true);
    const [shortcuts, setShortcuts] = useState<Partial<Keybinds>>({});
    const [displayList, setDisplayList] = useState<DisplayList>(NO_DISPLAYS);
    const [loggingOut, setLoggingOut] = useState(false);
    const [updateReady, setUpdateReady] = useState(false);
    const [appVersion, setAppVersion] = useState<string | null>(null);

    const loadDisplays = useCallback(async () => {
        try {
            const result = await window.api.settings.getDisplays();
            if (Array.isArray(result.displays)) setDisplayList(result);
        } catch {
            // A failed read keeps the list the window already shows.
        }
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [userState, protection, keybinds] = await Promise.all([
                window.api.common.getCurrentUser(),
                window.api.settings.getContentProtectionStatus(),
                window.api.settings.getCurrentShortcuts(),
            ]);
            if (userState.isLoggedIn) setAccount(accountOf({ userState }));
            setContentProtection(protection);
            setShortcuts(keybinds);
            await loadDisplays();
        } catch {
            // The window shows what it has; main logs the failed call.
        } finally {
            setLoading(false);
        }
    }, [loadDisplays]);

    useIpcEvent({
        channel: 'user-state-changed',
        listener: userState => {
            setAccount(accountOf({ userState }));
            setLoggingOut(false);
            void loadData();
        },
    });
    useIpcEvent({ channel: 'app:update-available', listener: () => setUpdateReady(false) });
    useIpcEvent({ channel: 'app:update-downloaded', listener: () => setUpdateReady(true) });
    useIpcEvent({ channel: 'app:update-not-available', listener: () => setUpdateReady(false) });

    useEffect(() => {
        void loadData();
        void loadDisplays();
        window.api.settings
            .getAppVersion()
            .then(setAppVersion)
            .catch(() => setAppVersion('Unknown'));
        window.api.settings.checkForUpdates().catch(() => undefined);
    }, [loadData, loadDisplays]);

    const toggleStealthMode = () => {
        window.api.settings
            .toggleContentProtection()
            .then(setContentProtection)
            .catch(() => undefined);
    };

    const selectDisplay = (displayId: number) => {
        window.api.settings
            .moveToDisplay({ displayId })
            .then(result => {
                if (result.success) setDisplayList(current => ({ ...current, currentDisplayId: displayId }));
            })
            .catch(() => undefined);
    };

    const logout = () => {
        setLoggingOut(true);
        window.api.settings
            .signOut()
            .catch(() => undefined)
            .finally(() => setLoggingOut(false));
    };

    const installUpdate = () => {
        window.api.settings.installUpdate().catch(() => alert('Failed to install update. Please try again.'));
    };

    if (loading) {
        return (
            <div className={CONTAINER}>
                <div className="flex items-center justify-center p-5 text-caption text-white-a70">
                    <div className="mr-1.5 size-3 animate-settings-spin rounded-circle border border-white-a20 border-t-white-a80" />
                    <span>Loading...</span>
                </div>
            </div>
        );
    }

    return (
        <div
            className={CONTAINER}
            onMouseEnter={() => {
                window.api.settings.cancelHide();
                void loadDisplays();
            }}
            onMouseLeave={() => window.api.settings.hide()}
        >
            <div className="relative z-1 flex items-start justify-between border-b border-border pb-1.5">
                <div>
                    <h1 className="m-0 mb-1 text-caption font-medium text-foreground">Whisper</h1>
                    <div className="m-0 text-caption text-white-a70">{accountLabel({ account })}</div>
                </div>
            </div>

            <div className={`flex items-center justify-between py-2 transition-all ${contentProtection ? 'opacity-100' : 'opacity-50'}`}>
                <div className={`mr-2 pt-0 opacity-100 transition-opacity duration-(--transition-duration-slow)`}>
                    <svg className="size-4" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path
                            d="M9.785 7.41787C8.7 7.41787 7.79 8.19371 7.55667 9.22621C7.0025 8.98704 6.495 9.05121 6.11 9.22037C5.87083 8.18204 4.96083 7.41787 3.88167 7.41787C2.61583 7.41787 1.58333 8.46204 1.58333 9.75121C1.58333 11.0404 2.61583 12.0845 3.88167 12.0845C5.08333 12.0845 6.06333 11.1395 6.15667 9.93787C6.355 9.79787 6.87417 9.53537 7.51 9.94954C7.615 11.1454 8.58333 12.0845 9.785 12.0845C11.0508 12.0845 12.0833 11.0404 12.0833 9.75121C12.0833 8.46204 11.0508 7.41787 9.785 7.41787ZM3.88167 11.4195C2.97167 11.4195 2.2425 10.6729 2.2425 9.75121C2.2425 8.82954 2.9775 8.08287 3.88167 8.08287C4.79167 8.08287 5.52083 8.82954 5.52083 9.75121C5.52083 10.6729 4.79167 11.4195 3.88167 11.4195ZM9.785 11.4195C8.875 11.4195 8.14583 10.6729 8.14583 9.75121C8.14583 8.82954 8.875 8.08287 9.785 8.08287C10.695 8.08287 11.43 8.82954 11.43 9.75121C11.43 10.6729 10.6892 11.4195 9.785 11.4195ZM12.6667 5.95954H1V6.83454H12.6667V5.95954ZM8.8925 1.36871C8.76417 1.08287 8.4375 0.931207 8.12833 1.03037L6.83333 1.46204L5.5325 1.03037L5.50333 1.02454C5.19417 0.93704 4.8675 1.10037 4.75083 1.39787L3.33333 5.08454H10.3333L8.91 1.39787L8.8925 1.36871Z"
                            fill="currentColor"
                        />
                    </svg>
                </div>
                <span className="flex-1 text-caption font-medium text-foreground">Stealth Mode</span>
                <div
                    className={`relative h-4 w-8 shrink-0 cursor-pointer rounded-full transition-all duration-(--transition-duration-base) ${contentProtection ? 'bg-blue-500' : 'bg-white-a20'}`}
                    onClick={toggleStealthMode}
                >
                    <div
                        className={`absolute top-0.5 left-0.5 size-3 rounded-circle bg-foreground shadow-control transition-transform duration-(--transition-duration-base) ${contentProtection ? 'translate-x-4' : ''}`}
                    />
                </div>
            </div>

            <div className="relative z-1 flex flex-col gap-0.5 py-1">
                {SHORTCUT_NAMES.map(({ name, action }) => {
                    const keys = shortcutKeys({ accelerator: shortcuts[action], isMac });
                    return (
                        <div key={action} className="flex items-center justify-between py-1 text-caption text-foreground">
                            <span className="font-light">{name}</span>
                            <div className="flex items-center gap-0.75">
                                {keys === null
                                    ? 'N/A'
                                    : keys.map((key, index) => (
                                          <span key={index} className={SHORTCUT_KEY}>
                                              {key}
                                          </span>
                                      ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            {displayList.displays.length > 1 && (
                <div className="border-t border-border py-1.5">
                    <div className="mb-1 flex items-center justify-between">
                        <span className="text-caption font-medium text-foreground">Monitor display</span>
                    </div>
                    <div className="flex max-h-30 flex-col gap-0.5 overflow-y-auto">
                        {displayList.displays.map(display => {
                            const selected = displayList.currentDisplayId === display.id;
                            return (
                                <div
                                    key={display.id}
                                    className={`flex cursor-pointer items-center justify-between rounded-xs border px-1.5 py-1 text-label transition-all ${selected ? 'border-system-blue-a60 bg-system-blue-a25 shadow-focus' : 'border-white-a0 bg-white-a5 hover:border-border hover:bg-border'}`}
                                    onClick={() => selectDisplay(display.id)}
                                >
                                    <span className={`flex-1 truncate text-foreground ${selected ? 'font-medium' : 'font-light'}`}>
                                        {display.name}
                                    </span>
                                    {selected && <span className="ml-1.5 text-micro font-medium text-system-blue-a80">Current</span>}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className="relative z-1 flex flex-1 flex-col gap-1 border-t border-border pt-1.5">
                <button className={`${BUTTON_PLAIN} w-full`} onClick={() => window.api.settings.openPersonalizePage().catch(() => undefined)}>
                    <span>Personalize / Meeting Notes</span>
                </button>

                <div className="flex gap-1">
                    <button
                        className={`${BUTTON_PLAIN} flex-1`}
                        onClick={() => window.api.settings.moveWindowStep({ direction: 'left' }).catch(() => undefined)}
                    >
                        <span>← Move</span>
                    </button>
                    <button
                        className={`${BUTTON_PLAIN} flex-1`}
                        onClick={() => window.api.settings.moveWindowStep({ direction: 'right' }).catch(() => undefined)}
                    >
                        <span>Move →</span>
                    </button>
                </div>

                <div className="flex gap-1">
                    {account.kind === 'signed-in' ? (
                        <button className={`${BUTTON_PLAIN} flex-1 ${loggingOut ? 'pointer-events-none opacity-70' : ''}`} onClick={logout}>
                            <span>Logout</span>
                            {loggingOut && (
                                <div className="ml-2 flex animate-slide-in-right items-center gap-0.5">
                                    {THINKING_DOT_DELAYS_S.map(delay => (
                                        <div
                                            key={delay}
                                            className="size-1 animate-thinking-pulse rounded-circle bg-muted-foreground"
                                            style={{ animationDelay: `${delay}s` }}
                                        />
                                    ))}
                                </div>
                            )}
                        </button>
                    ) : (
                        <button className={`${BUTTON_PLAIN} flex-1`} onClick={() => window.api.common.startWebappAuth().catch(() => undefined)}>
                            <span>Login</span>
                        </button>
                    )}
                    <button className={`${BUTTON_PLAIN} flex-1`} onClick={() => window.api.common.quitApplication().catch(() => undefined)}>
                        <span>Quit</span>
                    </button>
                </div>

                <div className="flex gap-1">
                    <button
                        className={`${BUTTON_PLAIN} w-full`}
                        onClick={() => window.api.settings.showPermissionOnboarding().catch(() => undefined)}
                    >
                        <span>View Onboarding</span>
                    </button>
                </div>

                <div className="flex gap-1">
                    <button className={`${BUTTON_PLAIN} w-full`} onClick={() => window.api.settings.openDbPath().catch(() => undefined)}>
                        <span>Open Whisper Storage</span>
                    </button>
                </div>

                {updateReady ? (
                    <button className={`${BUTTON_PRIMARY} w-full`} onClick={installUpdate}>
                        <span>Update &amp; Restart</span>
                    </button>
                ) : (
                    <div className="m-0 mt-4 text-center text-caption text-white-a70">Version {appVersion || 'Loading...'}</div>
                )}
            </div>
        </div>
    );
}

const THINKING_DOT_DELAYS_S = [-0.32, -0.16, 0];
