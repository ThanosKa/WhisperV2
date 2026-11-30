import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import type { Keybinds, StrandedSessionInfo, UserState } from '@/shared/ipc-types';
import {
    countdownText,
    headerShortcutKeys,
    listenButtonText,
    listenStatusOf,
    planLabel,
    planOf,
    planTooltip,
    pricingUrl,
    sttQuotaOf,
    type ListenStatus,
    type SttQuota,
} from './main-header-state';
import { CAPSULE, ROUND_BUTTON } from './header-styles';

// The main header: the plan label, Listen (with Done and the listen window toggle in a session),
// Show / Hide, Ask and the settings button, then the drag handle. Main holds the session; the header
// asks for each change and shows the status main reports back (`listen:changeSessionResult`).

const isMac = navigator.userAgent.includes('Mac');

const LISTEN_BUTTON =
    'relative flex h-6.5 cursor-pointer items-center justify-center overflow-hidden rounded-capsule border-none bg-transparent py-0 font-sans [-webkit-app-region:no-drag] disabled:cursor-default disabled:opacity-80 ' +
    "before:absolute before:inset-0 before:-z-1 before:rounded-capsule before:transition-[background] before:duration-(--transition-duration-fast) before:ease-css before:content-['']";

const ACTION_TEXT = 'flex items-center justify-center gap-2.5 pb-px';
const ACTION_TEXT_CONTENT = 'bg-transparent font-sans text-caption font-medium whitespace-nowrap wrap-break-word text-foreground';

const HEADER_ACTION =
    'box-border flex h-6.5 items-center justify-start gap-1.5 rounded-pill px-1 py-0.5 transition-[background] duration-(--transition-duration-fast) ease-css [-webkit-app-region:no-drag] hover:bg-gray-128-a40';

// The ripple rings' start times, and the sound bars' offsets, as the Lit CSS had them
const RIPPLE_DELAYS_S = [0, 0.8, 1.6, 2.4];
const SOUND_BAR_PATHS = ['M2 10v3', 'M6 6v11', 'M10 3v18', 'M14 8v7', 'M18 5v13', 'M22 10v3'];
const SOUND_BAR_DELAYS_S = [-0.2, -0.4, -0.6, -0.8, -1, -1.2];

export function MainHeader() {
    const [shortcuts, setShortcuts] = useState<Partial<Keybinds>>({});
    const [status, setStatus] = useState<ListenStatus>('beforeSession');
    const statusRef = useRef(status);
    statusRef.current = status;
    const [toggling, setTogglingState] = useState(false);
    // A second click before the re-render still sees the pending change
    const togglingRef = useRef(false);
    const setToggling = (value: boolean) => {
        togglingRef.current = value;
        setTogglingState(value);
    };
    const [plan, setPlan] = useState('free');
    const [apiQuota, setApiQuota] = useState<NonNullable<UserState['currentUser']>['apiQuota']>(null);
    const [sttQuota, setSttQuota] = useState<SttQuota>({ kind: 'available' });
    const [listenWindowVisible, setListenWindowVisible] = useState(false);
    // Re-renders the countdown every second while the quota is used up
    const [, setCountdownTick] = useState(0);

    const showUser = (user: UserState['currentUser']) => {
        if (user === null) return;
        setPlan(planOf({ user }));
        setApiQuota(user.apiQuota || null);
        const quota = sttQuotaOf({ sttQuota: user.sttQuota });
        if (quota !== undefined) setSttQuota(quota);
    };

    // A session the app quit during is offered in the recovery toast, under the header, before a session starts
    const offerRecovery = async (sessionInfo: StrandedSessionInfo) => {
        if (statusRef.current !== 'beforeSession') return;
        try {
            const headerBounds = await window.api.header.getPosition();
            await window.api.recovery.showToast({ sessionInfo, headerBounds });
        } catch {
            // Main logs a failed toast.
        }
    };

    useIpcEvent({
        channel: 'listen:changeSessionResult',
        listener: result => {
            setStatus(listenStatusOf({ result }));
            setToggling(false);
        },
    });
    useIpcEvent({
        channel: 'user-state-changed',
        listener: userState => {
            if (userState.currentUser) {
                showUser(userState.currentUser);
                return;
            }
            setPlan('free');
            setApiQuota(null);
            setSttQuota({ kind: 'available' });
        },
    });
    useIpcEvent({ channel: 'listen:stranded-session-detected', listener: sessionInfo => void offerRecovery(sessionInfo) });
    useIpcEvent({ channel: 'listen-window-visibility', listener: visible => setListenWindowVisible(visible) });
    useIpcEvent({ channel: 'stt:quotaExceeded', listener: ({ resetAt }) => setSttQuota({ kind: 'exceeded', resetAt }) });

    useEffect(() => {
        window.api.settings
            .getCurrentShortcuts()
            .then(setShortcuts)
            .catch(() => undefined);
        window.api.common
            .getCurrentUser()
            .then(userState => showUser(userState.currentUser))
            .catch(() => undefined);
        window.api.listen
            .getStrandedSession()
            .then(sessionInfo => (sessionInfo ? offerRecovery(sessionInfo) : undefined))
            .catch(() => undefined);
        window.api.listen
            .isWindowVisible()
            .then(visible => setListenWindowVisible(visible))
            .catch(() => undefined);
        // Runs once, on mount: `offerRecovery` reads the latest status through its ref.
    }, []);

    // While the quota is used up: tick the countdown, and make Listen available again at the reset time
    useEffect(() => {
        if (sttQuota.kind !== 'exceeded') return;
        const tick = setInterval(() => setCountdownTick(count => count + 1), 1000);
        const msUntilReset = sttQuota.resetAt === null ? 0 : new Date(sttQuota.resetAt).getTime() - Date.now();
        const reset = msUntilReset > 0 ? setTimeout(() => setSttQuota({ kind: 'available' }), msUntilReset) : undefined;
        return () => {
            clearInterval(tick);
            clearTimeout(reset);
        };
    }, [sttQuota]);

    const buttonText = listenButtonText({ status });
    const inSession = status === 'inSession';
    const paused = status === 'paused';
    const done = status === 'afterSession';
    const iconOnly = inSession || paused;
    const quotaExceeded = sttQuota.kind === 'exceeded';

    const changeSession = (text: typeof buttonText) => {
        if (togglingRef.current) return;
        setToggling(true);
        window.api.listen.changeSession({ buttonText: text }).catch(() => setToggling(false));
    };

    const toggleListenWindow = async () => {
        if (!iconOnly) return;
        try {
            const visible = await window.api.listen.isWindowVisible();
            await window.api.listen.setWindowVisibility({ visible: !visible });
            setListenWindowVisible(!visible);
        } catch {
            // The listen window keeps its visibility.
        }
    };

    const openPricing = () => {
        const url = pricingUrl({ plan, apiBaseUrl: window.api.env.API_BASE_URL });
        if (url !== null) window.api.common.openExternal(url).catch(() => undefined);
    };

    const listenButtonLayout = iconOnly ? 'w-auto gap-1 px-2.5' : 'w-23.75 gap-1.5 px-3.25';
    // In a session the button has no glass of its own; elsewhere it lightens on hover
    const listenButtonGlass = iconOnly ? 'before:bg-white-a0 hover:before:bg-white-a0' : 'before:bg-white-a15 hover:before:bg-white-a20';

    return (
        <div className="flex p-0.5">
            <div className={CAPSULE}>
                <button
                    className="mr-2 flex h-7 cursor-pointer items-center justify-center rounded-label border-none bg-blue-500-a50 px-4 py-0 font-sans text-small font-semibold whitespace-nowrap text-foreground opacity-100 [-webkit-app-region:no-drag]"
                    onMouseEnter={() => window.api.plan.setVisible({ visible: true })}
                    onMouseLeave={() => window.api.plan.setVisible({ visible: false })}
                    onClick={openPricing}
                    title={planTooltip({ plan, apiQuota })}
                >
                    {planLabel({ plan })}
                </button>

                <button
                    className={`${LISTEN_BUTTON} ${listenButtonLayout} ${listenButtonGlass} ${done ? '' : 'listen-ring'}`}
                    aria-label={buttonText}
                    onClick={() => changeSession(buttonText)}
                    disabled={toggling || quotaExceeded}
                >
                    {!iconOnly && (
                        <div className={ACTION_TEXT}>
                            <div className={ACTION_TEXT_CONTENT}>
                                {quotaExceeded ? countdownText({ resetAt: sttQuota.resetAt, now: Date.now() }) : buttonText}
                            </div>
                        </div>
                    )}
                    {!quotaExceeded && (
                        <div className={iconOnly ? 'flex items-center justify-center gap-1' : undefined}>
                            <ListenIcon status={status} toggling={toggling} iconOnly={iconOnly} />
                        </div>
                    )}
                </button>

                {iconOnly && (
                    <div onClick={() => void toggleListenWindow()} title={listenWindowVisible ? 'Hide listen window' : 'Show listen window'}>
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="text-foreground"
                        >
                            <path d={listenWindowVisible ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'} />
                        </svg>
                    </div>
                )}

                {paused && (
                    <button
                        className={`${LISTEN_BUTTON} w-23.75 gap-1.5 px-3.25 before:bg-white-a15 hover:before:bg-white-a20`}
                        onClick={() => changeSession('Done')}
                        disabled={toggling}
                    >
                        <div className={ACTION_TEXT}>
                            <div className={ACTION_TEXT_CONTENT}>Done</div>
                        </div>
                        <div>
                            <StopSquare />
                        </div>
                    </button>
                )}

                <div className={`${HEADER_ACTION} ml-2`} onClick={() => window.api.shortcuts.toggleAllWindowsVisibility().catch(() => undefined)}>
                    <div className={ACTION_TEXT}>
                        <div className={ACTION_TEXT_CONTENT}>Show / Hide</div>
                    </div>
                    <ShortcutKeys accelerator={shortcuts.toggleVisibility} />
                </div>

                <div className={`${HEADER_ACTION} ml-1`} onClick={() => window.api.ask.toggle().catch(() => undefined)}>
                    <div className={ACTION_TEXT}>
                        <div className={ACTION_TEXT_CONTENT}>Ask</div>
                    </div>
                    <ShortcutKeys accelerator={shortcuts.nextStep} />
                </div>

                <button
                    className="flex cursor-pointer items-center gap-1.5 rounded-circle border-none bg-transparent p-1.25 font-sans text-foreground transition-[background] duration-(--transition-duration-fast) ease-css [-webkit-app-region:no-drag] hover:bg-gray-128-a20"
                    aria-label="Settings"
                    onMouseEnter={() => window.api.settings.show()}
                    onMouseLeave={() => window.api.settings.hide()}
                >
                    <div className="flex items-center justify-center p-0.75">
                        <svg className="size-4" width="16" height="17" viewBox="0 0 16 17" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path
                                d="M8.0013 3.16406C7.82449 3.16406 7.65492 3.2343 7.5299 3.35932C7.40487 3.48435 7.33464 3.65392 7.33464 3.83073C7.33464 4.00754 7.40487 4.17711 7.5299 4.30213C7.65492 4.42716 7.82449 4.4974 8.0013 4.4974C8.17811 4.4974 8.34768 4.42716 8.47271 4.30213C8.59773 4.17711 8.66797 4.00754 8.66797 3.83073C8.66797 3.65392 8.59773 3.48435 8.47271 3.35932C8.34768 3.2343 8.17811 3.16406 8.0013 3.16406ZM8.0013 7.83073C7.82449 7.83073 7.65492 7.90097 7.5299 8.02599C7.40487 8.15102 7.33464 8.32058 7.33464 8.4974C7.33464 8.67421 7.40487 8.84378 7.5299 8.9688C7.65492 9.09382 7.82449 9.16406 8.0013 9.16406C8.17811 9.16406 8.34768 9.09382 8.47271 8.9688C8.59773 8.84378 8.66797 8.67421 8.66797 8.4974C8.66797 8.32058 8.59773 8.15102 8.47271 8.02599C8.34768 7.90097 8.17811 7.83073 8.0013 7.83073ZM8.0013 12.4974C7.82449 12.4974 7.65492 12.5676 7.5299 12.6927C7.40487 12.8177 7.33464 12.9873 7.33464 13.1641C7.33464 13.3409 7.40487 13.5104 7.5299 13.6355C7.65492 13.7605 7.82449 13.8307 8.0013 13.8307C8.17811 13.8307 8.34768 13.7605 8.47271 13.6355C8.59773 13.5104 8.66797 13.3409 8.66797 13.1641C8.66797 12.9873 8.59773 12.8177 8.47271 12.6927C8.34768 12.5676 8.17811 12.4974 8.0013 12.4974Z"
                                fill="currentColor"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                    </div>
                </button>
            </div>
        </div>
    );
}

// The Listen button's icon: the ripple while a change is pending, else one per status
function ListenIcon({ status, toggling, iconOnly }: { status: ListenStatus; toggling: boolean; iconOnly: boolean }) {
    // The Lit `.listen-icon svg` is 12x11, 16x16 in a session, and sits 1px low
    const size = iconOnly ? 'size-4' : 'h-2.75 w-3';
    if (toggling) {
        return (
            <div className="relative top-px flex h-2.75 w-3 items-center justify-center overflow-visible">
                {RIPPLE_DELAYS_S.map(delay => (
                    <div
                        key={delay}
                        className="absolute animate-listen-ripple rounded-circle border-2 border-white-a90"
                        style={{ animationDelay: `${delay}s` }}
                    />
                ))}
            </div>
        );
    }
    switch (status) {
        case 'inSession':
            return (
                <>
                    <svg
                        className={`relative top-px text-foreground ${size}`}
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <rect x="14" y="3" width="5" height="18" rx="1" />
                        <rect x="5" y="3" width="5" height="18" rx="1" />
                    </svg>
                    <SoundBars className={`relative top-px text-foreground ${size}`} animated />
                </>
            );
        case 'paused':
            return (
                <svg
                    className={`relative top-px text-foreground ${size}`}
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
                </svg>
            );
        case 'afterSession':
            return <StopSquare />;
        case 'beforeSession':
            return <SoundBars className={`relative top-px text-foreground ${size}`} animated={false} />;
    }
}

function SoundBars({ className, animated }: { className: string; animated: boolean }) {
    return (
        <svg
            className={className}
            width="12"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {SOUND_BAR_PATHS.map((d, index) => (
                <path
                    key={d}
                    d={d}
                    className={animated ? 'origin-center animate-audio-wave' : undefined}
                    style={animated ? { animationDelay: `${SOUND_BAR_DELAYS_S[index]}s` } : undefined}
                />
            ))}
        </svg>
    );
}

// Done's square, in the foreground color
function StopSquare() {
    return (
        <svg
            className="relative top-px h-2.75 w-3 text-foreground"
            width="9"
            height="9"
            viewBox="0 0 9 9"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
        >
            <rect width="9" height="9" rx="1" fill="currentColor" />
        </svg>
    );
}

function ShortcutKeys({ accelerator }: { accelerator: string | undefined }) {
    return (
        <div className="flex items-center justify-start gap-1">
            {headerShortcutKeys({ accelerator, isMac }).map((key, index) => (
                <div
                    key={index}
                    className="mx-0.5 flex size-5.5 items-center justify-center rounded-quarter bg-gray-128-a30 font-sans text-caption font-medium text-foreground"
                >
                    {key.kind === 'text' ? (
                        key.text
                    ) : (
                        <svg className="h-3 w-1.5" viewBox="0 0 6 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M1.5 1.3L5.1 10.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    )}
                </div>
            ))}
        </div>
    );
}

/** The drag handle beside the main header: dragging it moves the header window. */
export function DragHandle() {
    const startDrag = async (event: ReactMouseEvent) => {
        event.preventDefault();
        const { screenX: startX, screenY: startY } = event;
        const start = await window.api.header.getPosition();
        const move = (moveEvent: MouseEvent) => {
            window.api.header.moveTo({ x: start.x + (moveEvent.screenX - startX), y: start.y + (moveEvent.screenY - startY) }).catch(() => undefined);
        };
        window.addEventListener('mousemove', move, { capture: true });
        window.addEventListener('mouseup', () => window.removeEventListener('mousemove', move, { capture: true }), { once: true, capture: true });
    };

    return (
        <div className="flex items-center justify-center">
            <button
                className={`${ROUND_BUTTON} cursor-move [-webkit-app-region:drag]`}
                onMouseDown={event => void startDrag(event).catch(() => undefined)}
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-4 text-foreground"
                >
                    <path d="M12 2v20" />
                    <path d="m15 19-3 3-3-3" />
                    <path d="m19 9 3 3-3 3" />
                    <path d="M2 12h20" />
                    <path d="m5 9-3 3 3 3" />
                    <path d="m9 5 3-3 3 3" />
                </svg>
            </button>
        </div>
    );
}
