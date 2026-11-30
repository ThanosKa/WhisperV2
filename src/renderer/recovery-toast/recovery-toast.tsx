import { useEffect, useEffectEvent, useReducer, useState, type MouseEvent } from 'react';
import type { EventArgs } from '@/shared/ipc';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';

// The toast that offers to resume or finalize a session the app quit during. Main sends the session
// (`recovery-toast:show`); the header asks main to show the toast at startup.

type StrandedSession = EventArgs['recovery-toast:show'][0];

// The fade-out and the ripple last as long as their animations (--transition-duration-slow, --transition-duration-ripple).
const FADE_OUT_MS = 300;
const RIPPLE_MS = 600;

type ToastState =
    | { kind: 'hidden' }
    | { kind: 'shown'; session: StrandedSession; resuming: boolean }
    | { kind: 'fadingOut'; session: StrandedSession; resuming: boolean };

type ToastEvent =
    | { kind: 'show'; session: StrandedSession }
    | { kind: 'fadeOut' }
    | { kind: 'fadedOut' }
    | { kind: 'resumeStarted' }
    | { kind: 'resumeFailed' }
    | { kind: 'finalized' };

function toastReducer(state: ToastState, event: ToastEvent): ToastState {
    switch (event.kind) {
        case 'show':
            return { kind: 'shown', session: event.session, resuming: false };
        case 'fadeOut':
            return state.kind === 'hidden' ? state : { ...state, kind: 'fadingOut' };
        case 'fadedOut':
            return state.kind === 'fadingOut' ? { kind: 'hidden' } : state;
        case 'resumeStarted':
            return state.kind === 'shown' ? { ...state, resuming: true } : state;
        case 'resumeFailed':
            return state.kind === 'hidden' ? state : { ...state, resuming: false };
        case 'finalized':
            return { kind: 'hidden' };
    }
}

type RippleSpot = { id: number; x: number; y: number; size: number };

// The click ripple on Resume: a circle as large as the button, centred on the click, that grows and fades.
function Ripple({ spot, onDone }: { spot: RippleSpot; onDone: (id: number) => void }) {
    const done = useEffectEvent(() => onDone(spot.id));
    useEffect(() => {
        const timer = setTimeout(done, RIPPLE_MS);
        return () => clearTimeout(timer);
    }, []);
    return (
        <span
            className="pointer-events-none absolute block animate-ripple rounded-circle bg-white-a50"
            style={{ width: spot.size, height: spot.size, left: spot.x, top: spot.y }}
        />
    );
}

const SPINNER_RING_DELAYS_S = [0, 0.6, 1.2, 1.8];

function ResumeSpinner() {
    return (
        <span className="relative flex h-4 w-4 items-center justify-center">
            {SPINNER_RING_DELAYS_S.map(delay => (
                <span
                    key={delay}
                    className="absolute block animate-spinner-ring rounded-circle border-2 border-white-a90"
                    style={{ animationDelay: `${delay}s` }}
                />
            ))}
        </span>
    );
}

const ACTION_BUTTON =
    'relative flex h-7 min-w-20 flex-none items-center justify-center overflow-hidden rounded-window border px-4 py-0 font-sans text-caption font-semibold uppercase tracking-[0.3px] cursor-pointer transition-all duration-(--transition-duration-fast) ease-css disabled:cursor-not-allowed disabled:opacity-60';

export function RecoveryToast() {
    const [state, dispatch] = useReducer(toastReducer, { kind: 'hidden' });
    const [ripples, setRipples] = useState<RippleSpot[]>([]);

    useIpcEvent({ channel: 'recovery-toast:show', listener: session => dispatch({ kind: 'show', session }) });
    useIpcEvent({ channel: 'recovery-toast:hide', listener: () => dispatch({ kind: 'fadeOut' }) });

    useEffect(() => {
        if (state.kind !== 'fadingOut') return;
        const timer = setTimeout(() => dispatch({ kind: 'fadedOut' }), FADE_OUT_MS);
        return () => clearTimeout(timer);
    }, [state.kind]);

    if (state.kind === 'hidden') return null;

    const fadingOut = state.kind === 'fadingOut';

    const resume = async (event: MouseEvent<HTMLButtonElement>) => {
        if (state.kind !== 'shown' || state.resuming) return;
        dispatch({ kind: 'resumeStarted' });
        const rect = event.currentTarget.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const spot = { id: event.timeStamp, x: event.clientX - rect.left - size / 2, y: event.clientY - rect.top - size / 2, size };
        setRipples(current => [...current, spot]);

        // Main logs a failed action; the button comes back so the user can try again.
        const result = await window.api.recovery.handleAction({ action: 'resume', sessionId: state.session.id });
        dispatch(result.success ? { kind: 'fadeOut' } : { kind: 'resumeFailed' });
    };

    // The toast closes at once; main finalizes in the background and logs a failure.
    const finalize = () => {
        dispatch({ kind: 'finalized' });
        window.api.recovery.handleAction({ action: 'finalize', sessionId: state.session.id }).catch(() => undefined);
    };

    const removeRipple = (id: number) => setRipples(current => current.filter(ripple => ripple.id !== id));

    return (
        <div
            className={`box-border flex h-full w-full flex-col justify-between rounded-panel border border-white-a25 bg-gray-18-a85 p-4 font-sans shadow-toast backdrop-blur-[10px] ${fadingOut ? 'animate-toast-out' : 'animate-toast-in'}`}
        >
            <div className="flex items-center justify-between">
                <div className="flex min-w-0 flex-1 items-center">
                    <div className="mr-2.5 h-2 w-2 shrink-0 animate-status-pulse rounded-circle bg-warning" />
                    <div className="min-w-0 flex-1">
                        <div className="text-small font-medium leading-[1.2] text-white-a95">Resume session?</div>
                        <div className="mt-0.5 truncate text-caption text-white-a50">{`"${state.session.title || 'Session'}"`}</div>
                    </div>
                </div>
                <button
                    type="button"
                    className="flex h-5.5 w-5.5 shrink-0 cursor-pointer items-center justify-center rounded-md border-none bg-white-a5 p-0 font-sans text-lead leading-none text-white-a40 transition-all duration-(--transition-duration-base) ease-css hover:bg-border hover:text-foreground"
                    onClick={() => dispatch({ kind: 'fadeOut' })}
                >
                    ×
                </button>
            </div>
            <div className="flex justify-between gap-2">
                <button
                    type="button"
                    className={`${ACTION_BUTTON} border-white-a20 bg-border enabled:hover:border-white-a30 enabled:hover:bg-white-a20 ${state.resuming ? 'text-white-a70' : 'text-foreground'}`}
                    disabled={fadingOut || state.resuming}
                    onClick={event => void resume(event)}
                >
                    {state.resuming ? <ResumeSpinner /> : 'Resume'}
                    {ripples.map(spot => (
                        <Ripple key={spot.id} spot={spot} onDone={removeRipple} />
                    ))}
                </button>
                <button
                    type="button"
                    className={`${ACTION_BUTTON} border-white-a15 bg-transparent text-white-a70 enabled:hover:border-white-a25 enabled:hover:text-white-a90`}
                    disabled={fadingOut}
                    onClick={finalize}
                >
                    Finalize
                </button>
            </div>
        </div>
    );
}
