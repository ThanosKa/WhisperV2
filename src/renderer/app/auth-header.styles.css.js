import { css } from '../assets/lit-core-2.7.4.min.js';

export const authHeaderStyles = css`
    :host {
        display: flex;
        padding: 2px;
        transition:
            transform var(--transition-duration-base) var(--ease-power4-out),
            opacity var(--transition-duration-base) var(--ease-css-out);
    }

    :host(.hiding) {
        animation: slideUp var(--transition-duration-slow) var(--ease-sharp) forwards;
    }

    :host(.showing) {
        animation: slideDown var(--transition-duration-drop) var(--ease-back-out) forwards;
    }

    :host(.sliding-in) {
        animation: fadeIn var(--transition-duration-base) var(--ease-css-out) forwards;
    }

    :host(.hidden) {
        opacity: 0;
        transform: translateY(-150%) scale(0.85);
        pointer-events: none;
    }

    * {
        font-family: var(--font-sans);
        cursor: default;
        user-select: none;
    }

    /* Auth Header Container */
    .auth-header {
        -webkit-app-region: no-drag;
        width: max-content;
        height: 45px;
        padding: 2px 10px 2px 13px;
        background: transparent;
        border-radius: var(--radius-capsule);
        justify-content: space-between;
        align-items: center;
        display: inline-flex;
        box-sizing: border-box;
        position: relative;
    }

    .auth-header::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 100%;
        background: var(--gray-11-a66);
        border: 1px solid var(--white-a40);
        border-radius: var(--radius-capsule);
        box-shadow: var(--shadow-header);
        z-index: -1;
    }

    .auth-header::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border-radius: var(--radius-capsule);
        padding: 1px;
        background: transparent;
        pointer-events: none;
    }

    /* Auth Login Button */
    .auth-login-button {
        -webkit-app-region: no-drag;
        height: 26px;
        padding: 0 13px;
        background: transparent;
        border-radius: var(--radius-capsule);
        justify-content: center;
        width: auto;
        align-items: center;
        gap: 6px;
        display: flex;
        border: none;
        cursor: pointer;
        position: relative;
        overflow: hidden;
    }

    .auth-login-button:disabled {
        cursor: default;
        opacity: 0.8;
    }

    .auth-login-button:hover::before {
        background: var(--white-a20);
    }

    .auth-login-button::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: var(--white-a15);
        border-radius: var(--radius-capsule);
        z-index: -1;
        transition: background var(--transition-duration-fast) var(--ease-css);
    }

    .auth-login-button::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border-radius: var(--radius-capsule);
        padding: 1px;
        background: linear-gradient(169deg, var(--white-a15) 0%, var(--border) 50%, var(--white-a15) 100%);
        -webkit-mask:
            linear-gradient(var(--foreground) 0 0) content-box,
            linear-gradient(var(--foreground) 0 0);
        -webkit-mask-composite: destination-out;
        mask-composite: exclude;
        pointer-events: none;
    }

    /* Text-only variant for auth login button */
    .auth-login-button.text-link {
        width: auto;
        padding: 0 6px;
        background: transparent;
        border-radius: var(--radius-pill);
        transition: background var(--transition-duration-fast) var(--ease-css);
    }

    .auth-login-button.text-link::before,
    .auth-login-button.text-link::after {
        display: none;
    }

    .auth-login-button.text-link .auth-button-text {
        color: var(--foreground);
        text-decoration: none;
    }

    /* Match hover background */
    .auth-login-button.text-link:hover {
        background: var(--gray-128-a40);
        border-radius: var(--radius-pill);
    }

    /* Auth button content */
    .auth-button-content {
        padding-bottom: 1px;
        justify-content: center;
        align-items: center;
        gap: 10px;
        display: flex;
    }

    .auth-button-text {
        color: var(--foreground);
        font-size: var(--text-caption);
        font-family: var(--font-sans);
        font-weight: 500;
        word-wrap: break-word;
        white-space: nowrap;
        background: transparent;
    }

    /* Loading dots styles for AuthHeader */
    .loading-dots {
        display: flex;
        align-items: center;
        gap: 5px;
    }

    .loading-dots span {
        width: 6px;
        height: 6px;
        background-color: var(--foreground);
        border-radius: var(--radius-circle);
        animation: pulse var(--animation-duration-bounce) infinite var(--ease-css-in-out) both;
    }

    .loading-dots span:nth-of-type(1) {
        animation-delay: -0.32s;
    }

    .loading-dots span:nth-of-type(2) {
        animation-delay: -0.16s;
    }

    @keyframes pulse {
        0%,
        80%,
        100% {
            opacity: 0.2;
        }
        40% {
            opacity: 1;
        }
    }

    /* Water Drop Ripple animation */
    .water-drop-ripple {
        width: 30px;
        height: 30px;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .ripple-ring {
        position: absolute;
        border: 1.5px solid var(--white-a80);
        border-radius: var(--radius-circle);
        animation: water-ripple-pulse var(--animation-duration-shine) infinite var(--ease-css-out);
    }

    .ripple-ring:nth-child(1) {
        animation-delay: 0s;
    }
    .ripple-ring:nth-child(2) {
        animation-delay: 0.8s;
    }
    .ripple-ring:nth-child(3) {
        animation-delay: 1.6s;
    }
    .ripple-ring:nth-child(4) {
        animation-delay: 2.4s;
    }

    @keyframes water-ripple-pulse {
        0% {
            width: 4px;
            height: 4px;
            opacity: 1;
            border-width: 2px;
        }
        70% {
            width: 28px;
            height: 28px;
            opacity: 0.6;
            border-width: 1px;
        }
        100% {
            width: 40px;
            height: 40px;
            opacity: 0;
            border-width: 0.5px;
        }
    }

    /* ────────────────[ GLASS BYPASS ]─────────────── */
    :host-context(body.has-glass) .auth-header,
    :host-context(body.has-glass) .auth-login-button {
        background: transparent !important;
        filter: none !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
    }

    :host-context(body.has-glass) .auth-header::before,
    :host-context(body.has-glass) .auth-header::after,
    :host-context(body.has-glass) .auth-login-button::before,
    :host-context(body.has-glass) .auth-login-button::after {
        display: none !important;
    }

    :host-context(body.has-glass) .auth-login-button:hover::before {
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

    :host-context(body.has-glass) .auth-header,
    :host-context(body.has-glass) .auth-login-button {
        border-radius: 0 !important;
    }
    :host-context(body.has-glass) {
        animation: none !important;
        transition: none !important;
        transform: none !important;
        will-change: auto !important;
    }
`;
