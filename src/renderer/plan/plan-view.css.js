import { css } from '../assets/lit-core-2.7.4.min.js';

export const planViewStyles = css`
    :host {
        display: block;
        width: 100%;
        height: 100%;
        opacity: 1;
        transform: translateY(0);
        pointer-events: auto;
    }

    .plan-menu-wrapper {
        background: var(--black-a90);
        border: 1px solid var(--white-a25);
        border-radius: var(--radius-panel);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        box-shadow: var(--shadow-popover);
        overflow: hidden;
        box-sizing: border-box;
        width: 100%;
        height: 100%;
        min-height: 60px;
    }

    .plan-content {
        padding: 12px 16px;
        color: var(--foreground);
        font-family: var(--font-helvetica-system);
    }

    .plan-primary-text {
        font-size: var(--text-body);
        font-weight: 500;
        color: var(--foreground);
        line-height: 1.4;
        margin: 0 0 4px 0;
    }

    .plan-secondary-text {
        font-size: var(--text-caption);
        color: var(--white-a70);
        line-height: 1.3;
        margin: 4px 0 0 0;
    }

    .plan-loading {
        font-size: var(--text-caption);
        color: var(--white-a70);
        margin: 0;
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .loading-spinner {
        width: 12px;
        height: 12px;
        border: 1px solid var(--white-a30);
        border-top: 1px solid var(--white-a80);
        border-radius: var(--radius-circle);
        animation: spin var(--animation-duration-spin) var(--ease-linear) infinite;
    }

    @keyframes spin {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }

    /* Enhanced visual styling matching the glass design */
    .plan-menu-wrapper::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, var(--border) 0%, var(--white-a5) 50%, var(--white-a0) 100%);
        border-radius: var(--radius-panel);
        pointer-events: none;
        z-index: -1;
    }

    /* Responsive adjustments */
    @media (max-width: 320px) {
        :host {
            min-width: 200px;
        }

        .plan-content {
            padding: 10px 12px;
        }

        .plan-primary-text {
            font-size: var(--text-small);
        }

        .plan-secondary-text {
            font-size: var(--text-label);
        }
    }

    /* Glass bypass mode compatibility */
    :host-context(body.has-glass) .plan-menu-wrapper {
        background: transparent !important;
        border: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        box-shadow: none !important;
    }

    :host-context(body.has-glass) .plan-menu-wrapper::before {
        display: none !important;
    }

    :host-context(body.has-glass) .plan-content {
        background: transparent !important;
    }

    :host-context(body.has-glass) * {
        animation: none !important;
        transition: none !important;
        transform: none !important;
        filter: none !important;
        backdrop-filter: none !important;
        box-shadow: none !important;
    }

    /* Exception: Allow loading spinner animation even in glass mode */
    :host-context(body.has-glass) .loading-spinner {
        animation: spin var(--animation-duration-spin) var(--ease-linear) infinite !important;
    }
`;
