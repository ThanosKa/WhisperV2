import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HEADER_WINDOW_SIZES } from './header-state';
import { allGranted, microphoneGranted, needsRequest, primaryButton, type Grants, type PermissionStep } from './permission-state';

// The permission setup, shown in the 950x750 header window: step one grants the microphone and
// screen recording (checked every second), step two shows the commands and signs in or continues to
// the main header. Each part slides in after the one before it.

const COMMANDS = [
    { title: 'Show / Hide', description: 'Toggle Whisper visibility', shortcuts: ['⌘', '\\'] },
    { title: 'Ask Anything', description: 'Open the AI assistant', shortcuts: ['⌘', '↵'] },
    { title: 'Clear', description: 'Clear current conversation and reload', shortcuts: ['⌘', 'R'] },
    { title: 'Move', description: 'Reposition Whisper window', shortcuts: ['⌘', '←', '→'] },
] as const;

// Each command row comes in 0.1 s after the one above it
const COMMAND_DELAYS_S = [0.6, 0.7, 0.8, 0.9];

// The Lit steps waited this long before switching
const STEP_SWITCH_MS = 150;

const BUTTON_BASE =
    'min-w-30 cursor-pointer rounded-lg border border-white-a25 bg-background px-5 py-2.5 text-center text-body font-medium whitespace-nowrap text-foreground backdrop-blur-[25px] permission-button-motion [-webkit-app-region:no-drag]';
const CTA_BUTTON = `${BUTTON_BASE} enabled:hover:bg-gray-11-a66 enabled:hover:[transform:translateY(-1px)_scale(1.02)] enabled:active:[transform:scale(0.98)] disabled:cursor-not-allowed disabled:opacity-60`;
const NAV_BUTTON = `${BUTTON_BASE} pointer-events-auto animate-permission-nav-in enabled:hover:border-white-a40 enabled:hover:bg-gray-11-a75 enabled:hover:shadow-lift enabled:hover:[transform:translateY(-2px)_scale(1.04)] enabled:active:[transform:scale(0.98)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40`;

const TITLE = 'm-0 mb-2 text-center text-hero font-bold tracking-[-0.5px] text-shadow-glow permission-title-gradient animate-permission-title-in';
const SUBTITLE = 'm-0 mb-10 text-center text-lead leading-[1.4] font-normal text-white-a80 animate-permission-subtitle-in';
const ROW_TITLE = 'text-heading leading-[1.2] font-semibold text-foreground';
const ROW_DESCRIPTION = 'text-title leading-[1.3] text-muted-foreground';

export function PermissionSetup({ onContinue, onLogin }: { onContinue: () => void; onLogin: () => void }) {
    const [grants, setGrants] = useState<Grants>({ microphone: 'unknown', screen: 'unknown' });
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [step, setStep] = useState<PermissionStep>('permissions');
    const [switchingStep, setSwitchingStep] = useState(false);
    const checking = useRef(false);

    const checkPermissions = async () => {
        if (checking.current) return;
        checking.current = true;
        try {
            const permissions = await window.api.permissions.check();
            setGrants({ microphone: permissions.microphone, screen: permissions.screen });
        } catch {
            // The next check, a second later, tries again.
        } finally {
            checking.current = false;
        }
    };

    // The Lit setup asked main for its size when it first drew, and again each time the user check
    // went from failing to answering or back (its `userMode` changed between its default and the answer's)
    const resize = () => window.api.header.resize(HEADER_WINDOW_SIZES.permission).catch(() => undefined);
    const userAnswered = useRef(false);

    // Whether the user is signed in decides the commands step's button
    const checkUser = async () => {
        try {
            const userState = await window.api.common.getCurrentUser();
            setIsLoggedIn(userState.isLoggedIn);
            if (!userAnswered.current) void resize();
            userAnswered.current = true;
        } catch {
            setIsLoggedIn(false);
            if (userAnswered.current) void resize();
            userAnswered.current = false;
        }
    };

    useEffect(() => {
        void resize();
        let stopped = false;
        let poll: ReturnType<typeof setInterval> | undefined;
        void (async () => {
            await checkUser();
            await checkPermissions();
            if (stopped) return;
            poll = setInterval(() => void checkUser().then(checkPermissions), 1000);
        })();
        return () => {
            stopped = true;
            clearInterval(poll);
        };
        // Runs on mount only: the checks read and write state through setters and refs.
    }, []);

    const granted = allGranted(grants);

    const requestMicrophone = async () => {
        if (grants.microphone === 'granted') return;
        try {
            const permissions = await window.api.permissions.check();
            if (permissions.microphone === 'granted') {
                setGrants(current => ({ ...current, microphone: 'granted' }));
                return;
            }
            if (!needsRequest({ status: permissions.microphone })) return;
            const result = await window.api.permissions.requestMicrophone();
            if (microphoneGranted({ result })) setGrants(current => ({ ...current, microphone: 'granted' }));
        } catch {
            // The periodic check shows the permission once macOS grants it.
        }
    };

    const openScreenRecording = async () => {
        if (grants.screen === 'granted') return;
        try {
            const permissions = await window.api.permissions.check();
            if (permissions.screen === 'granted') {
                setGrants(current => ({ ...current, screen: 'granted' }));
                return;
            }
            if (needsRequest({ status: permissions.screen })) await window.api.permissions.openSystemPreferences({ pane: 'screen-recording' });
        } catch {
            // The periodic check shows the permission once macOS grants it.
        }
    };

    const switchStep = (next: PermissionStep) => {
        if (switchingStep || step === next) return;
        setSwitchingStep(true);
        setTimeout(() => {
            setStep(next);
            setSwitchingStep(false);
        }, STEP_SWITCH_MS);
    };

    const primary = primaryButton({ step, isLoggedIn, allGranted: granted });
    const runPrimary = () => {
        switch (primary.action) {
            case 'next':
                return switchStep('commands');
            case 'login':
                return onLogin();
            case 'continue':
                return granted ? onContinue() : undefined;
            case 'back-to-permissions':
                return setStep('permissions');
        }
    };

    return (
        <div className="box-border font-helvetica-system will-change-[opacity,transform] **:box-border **:font-helvetica-system">
            <div className="permission-backdrop relative flex h-187.5 w-237.5 flex-col items-center justify-center overflow-hidden rounded-none border-none p-10 backdrop-blur-[20px] [-webkit-app-region:no-drag]">
                <button
                    className="absolute top-10 right-10 z-10 flex size-8 animate-permission-close-in cursor-pointer items-center justify-center border-none bg-transparent p-0 text-lead leading-none text-white-a70 transition-[transform,color] duration-(--transition-duration-instant) ease-css [-webkit-app-region:no-drag] hover:text-foreground hover:[transform:scale(1.1)] active:[transform:scale(0.9)]"
                    onClick={() => window.api.common.quitApplication().catch(() => undefined)}
                    title="Close application"
                >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                        <path d="M2 2L14 14M14 2L2 14" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                </button>

                <div className={`relative flex w-full max-w-150 flex-col items-center ${switchingStep ? '' : 'animate-permission-step-in'}`}>
                    {step === 'permissions' ? (
                        <PermissionsStep
                            key={granted ? 'ready' : 'request'}
                            grants={grants}
                            onMicrophone={requestMicrophone}
                            onScreen={openScreenRecording}
                        />
                    ) : (
                        <CommandsStep />
                    )}
                </div>

                <div className="pointer-events-none absolute right-10 bottom-10 left-10 flex items-center justify-between">
                    {step === 'commands' ? (
                        <button className={NAV_BUTTON} onClick={() => switchStep('permissions')}>
                            Back
                        </button>
                    ) : (
                        <div />
                    )}
                    {/* A new button per step, so it comes in again, as the Lit one did */}
                    <button key={step} className={NAV_BUTTON} onClick={runPrimary} disabled={primary.disabled}>
                        {primary.label}
                    </button>
                </div>
            </div>
        </div>
    );
}

// Step one: the two permissions, each with its button; once both are granted, "Ready to Go"
function PermissionsStep({ grants, onMicrophone, onScreen }: { grants: Grants; onMicrophone: () => void; onScreen: () => void }) {
    if (allGranted(grants)) {
        return (
            <>
                <LogoMedallion />
                <h1 className={TITLE}>Ready to Go</h1>
                <div className={SUBTITLE}>All permissions have been granted successfully.</div>
                <div className="flex w-full animate-permission-rows-in flex-col gap-4">
                    <PermissionRow icon={<MicrophoneIcon />} title="Microphone" description="Access granted" granted button={<GrantedButton />} />
                    <PermissionRow icon={<ScreenIcon />} title="Screen Recording" description="Access granted" granted button={<GrantedButton />} />
                </div>
            </>
        );
    }
    const microphone = grants.microphone === 'granted';
    const screen = grants.screen === 'granted';
    return (
        <>
            <LogoMedallion />
            <h1 className={TITLE}>Permissions</h1>
            <div className={SUBTITLE}>Give Whisper access to see and hear your screen for the best experience.</div>
            <div className="flex w-full animate-permission-rows-in flex-col gap-4">
                <PermissionRow
                    icon={<MicrophoneIcon />}
                    title="Microphone"
                    description="Let Whisper hear audio for transcription."
                    granted={microphone}
                    button={
                        <button className={CTA_BUTTON} onClick={onMicrophone} disabled={microphone}>
                            {microphone ? 'Granted' : 'Request...'}
                        </button>
                    }
                />
                <PermissionRow
                    icon={<ScreenIcon />}
                    title="Screen Recording"
                    description="Let Whisper see your screen content."
                    granted={screen}
                    button={
                        <button className={CTA_BUTTON} onClick={onScreen} disabled={screen}>
                            {screen ? 'Granted' : 'Open'}
                        </button>
                    }
                />
            </div>
        </>
    );
}

function GrantedButton() {
    return (
        <button className={CTA_BUTTON} disabled>
            Granted
        </button>
    );
}

function PermissionRow({
    icon,
    title,
    description,
    granted,
    button,
}: {
    icon: ReactNode;
    title: string;
    description: string;
    granted: boolean;
    button: ReactNode;
}) {
    return (
        <div className="flex items-center justify-between gap-6 rounded-xl border border-border bg-white-a5 px-6 py-5">
            <div className="flex min-w-0 items-center gap-4">
                {icon}
                <div className="flex flex-col gap-1">
                    <div className={ROW_TITLE}>{title}</div>
                    <div className={ROW_DESCRIPTION}>{description}</div>
                </div>
            </div>
            <div className="flex items-center gap-3">
                {granted && (
                    <svg className="size-7 shrink-0 text-success" viewBox="0 0 20 20" fill="currentColor">
                        <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clipRule="evenodd"
                        />
                    </svg>
                )}
                {button}
            </div>
        </div>
    );
}

// Step two: the shortcuts Whisper is used with
function CommandsStep() {
    return (
        <>
            <h1 className={TITLE}>Commands We Love</h1>
            <div className={SUBTITLE}>Whisper works with these easy to remember commands.</div>
            <div className="flex w-full animate-permission-rows-in flex-col gap-5">
                {COMMANDS.map((command, index) => (
                    <div
                        key={command.title}
                        className="flex animate-permission-command-in items-center justify-between gap-6 px-0 py-4"
                        style={{ animationDelay: `${COMMAND_DELAYS_S[index]}s` }}
                    >
                        <div className="flex flex-col gap-1">
                            <div className={ROW_TITLE}>{command.title}</div>
                            <div className={ROW_DESCRIPTION}>{command.description}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                            {command.shortcuts.map(key => (
                                <div
                                    key={key}
                                    className="min-w-8 rounded-md border border-white-a25 bg-background px-3 py-2 text-center text-body font-medium text-white-a90 backdrop-blur-[25px]"
                                >
                                    {key}
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </>
    );
}

function LogoMedallion() {
    return (
        <div className="mb-6 flex size-25 animate-permission-logo-in items-center justify-center rounded-circle border-2 border-white-a20 bg-black shadow-card [transform:rotate(-180deg)_scale(0)]">
            <div className="text-display font-bold tracking-[-1px] text-foreground">W</div>
        </div>
    );
}

// The Lit icons are drawn 28px with a white stroke at 90%
const PERMISSION_ICON = 'size-7 shrink-0 text-foreground opacity-90';

function MicrophoneIcon() {
    return (
        <svg
            className={PERMISSION_ICON}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M12 19v3" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <rect x="9" y="2" width="6" height="13" rx="3" />
        </svg>
    );
}

function ScreenIcon() {
    return (
        <svg
            className={PERMISSION_ICON}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <rect width="18" height="12" x="3" y="4" rx="2" ry="2" />
            <line x1="2" x2="22" y1="20" y2="20" />
        </svg>
    );
}
