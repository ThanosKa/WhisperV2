import { useEffect, useRef, useState } from 'react';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import { CAPSULE, ROUND_BUTTON } from './header-styles';

// The sign-in header: "Open browser to login" starts the browser sign-in; while it is pending the
// button shows three dots, and a refresh button beside the capsule resets it. Signing in (main's
// `user-state-changed`) or a failed sign-in (`auth-failed`) ends the pending state.

const LOGIN_DOT_DELAYS_S = [-0.32, -0.16, 0];

export function AuthHeader({ startLogin }: { startLogin: boolean }) {
    // The login button's pending state, and the refresh button's: sign-in started from any window shows the refresh button
    const [loggingIn, setLoggingInState] = useState(false);
    const loggingInRef = useRef(false);
    const setLoggingIn = (value: boolean) => {
        loggingInRef.current = value;
        setLoggingInState(value);
    };
    const [refreshShown, setRefreshShown] = useState(false);

    const login = async () => {
        if (loggingInRef.current) return;
        setLoggingIn(true);
        window.api.auth.notifyStarted();
        try {
            await window.api.common.startWebappAuth();
        } catch {
            setLoggingIn(false);
        }
    };

    const reset = () => {
        window.api.common
            .resetAuthState()
            .then(() => {
                setLoggingIn(false);
                setRefreshShown(false);
            })
            .catch(() => undefined);
    };

    useIpcEvent({
        channel: 'user-state-changed',
        listener: userState => {
            if (!userState.isLoggedIn) return;
            setLoggingIn(false);
            setRefreshShown(false);
        },
    });
    useIpcEvent({
        channel: 'auth-failed',
        listener: () => {
            setLoggingIn(false);
            setRefreshShown(false);
        },
    });
    useIpcEvent({ channel: 'auth-started', listener: () => setRefreshShown(true) });

    // The permission setup's Login opens this header with sign-in started, once
    const startedOnMount = useRef(false);
    useEffect(() => {
        if (!startLogin || startedOnMount.current) return;
        startedOnMount.current = true;
        void login();
        setRefreshShown(true);
        // Runs on mount only: `startLogin` is fixed for the life of this header.
    }, []);

    return (
        <>
            <div className="flex p-0.5">
                <div className={CAPSULE}>
                    <button
                        className="relative flex h-6.5 w-auto cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-pill border-none bg-transparent px-1.5 py-0 font-sans transition-[background] duration-(--transition-duration-fast) ease-css [-webkit-app-region:no-drag] hover:bg-gray-128-a40 disabled:cursor-default disabled:opacity-80"
                        onClick={() => void login()}
                        disabled={loggingIn}
                    >
                        <div className="flex items-center justify-center gap-2.5 pb-px">
                            <div className="bg-transparent font-sans text-caption font-medium whitespace-nowrap wrap-break-word text-foreground">
                                Open browser to login
                            </div>
                            {loggingIn && (
                                <div className="flex items-center gap-1.25">
                                    {LOGIN_DOT_DELAYS_S.map(delay => (
                                        <span
                                            key={delay}
                                            className="size-1.5 animate-login-pulse rounded-circle bg-foreground"
                                            style={{ animationDelay: `${delay}s` }}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    </button>
                </div>
            </div>
            <div className="flex items-center justify-center">
                {refreshShown && (
                    <button className={`${ROUND_BUTTON} cursor-pointer [-webkit-app-region:no-drag]`} onClick={reset}>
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
                            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                            <path d="M3 3v5h5" />
                            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                            <path d="M16 16h5v5" />
                        </svg>
                    </button>
                )}
            </div>
        </>
    );
}
