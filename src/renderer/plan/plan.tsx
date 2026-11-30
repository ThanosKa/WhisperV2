import { useEffect, useState } from 'react';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import { applyCurrentUser, applyQuotaUpdate, applyUserState, loadingPlanState, planTexts, type PlanState } from './plan-usage';

// The plan tooltip: how many AI responses the user has left today and how much meeting time. Main
// shows it while the pointer is over the header's plan button and keeps it open while the pointer is
// over the window (`cancelHide`); when the pointer leaves, main hides it. The numbers come from the
// current user, then from `user-state-changed` and `quota:update`; the window makes no network call.

// The glass panel: the Lit `.plan-menu-wrapper`, with its `::before` gradient layer.
const WRAPPER =
    'relative box-border h-full min-h-15 w-full overflow-hidden rounded-panel border border-white-a25 bg-black-a90 shadow-popover backdrop-blur-[20px] ' +
    "before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-panel before:bg-linear-[135deg,var(--border)_0%,var(--white-a5)_50%,var(--white-a0)_100%] before:content-['']";

const LINE = 'm-0 text-caption leading-[1.3] text-white-a70';

export function Plan() {
    const [state, setState] = useState<PlanState>(loadingPlanState);

    useIpcEvent({ channel: 'user-state-changed', listener: userState => setState(current => applyUserState({ state: current, userState })) });
    useIpcEvent({ channel: 'quota:update', listener: update => setState(current => applyQuotaUpdate({ state: current, update })) });

    useEffect(() => {
        let cancelled = false;
        void window.api.common.getCurrentUser().then(userState => {
            if (cancelled) return;
            setState(current => applyCurrentUser({ state: current, userState }));
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const texts = planTexts({ state });

    return (
        <div className={WRAPPER} onMouseEnter={() => window.api.plan.cancelHide()} onMouseLeave={() => window.api.plan.hide()}>
            <div className="px-4 py-3 font-helvetica-system text-foreground max-[320px]:px-3 max-[320px]:py-2.5">
                {texts.kind === 'loading' ? (
                    <div className={`${LINE} flex items-center gap-2`}>
                        <div className="size-3 animate-plan-spin rounded-circle border border-white-a30 border-t-white-a80" />
                        <span>Loading...</span>
                    </div>
                ) : (
                    <>
                        <p className="m-0 mb-1 text-body leading-[1.4] font-medium text-foreground max-[320px]:text-small">{texts.primary}</p>
                        {texts.secondary !== null && <p className={`${LINE} mt-1 max-[320px]:text-label`}>{texts.secondary}</p>}
                        {texts.meeting !== null && <p className={`${LINE} mt-1 max-[320px]:text-label`}>{texts.meeting}</p>}
                    </>
                )}
            </div>
        </div>
    );
}
