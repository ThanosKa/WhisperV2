import { css } from '../assets/lit-core-2.7.4.min.js';

export const mainHeaderStyles = css`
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

    .header {
        -webkit-app-region: no-drag;
        width: max-content;
        height: 45px;
        padding: 2px 10px 2px 13px;
        background: transparent;
        // overflow: hidden;
        border-radius: var(--radius-capsule);
        /* backdrop-filter: blur(1px); */
        justify-content: space-between;
        align-items: center;
        display: inline-flex;
        box-sizing: border-box;
        position: relative;
    }

    .header::before {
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

    .header::after {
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

    .listen-button {
        -webkit-app-region: no-drag;
        height: 26px;
        padding: 0 13px;
        background: transparent;
        border-radius: var(--radius-capsule);
        justify-content: center;
        width: 95px;
        align-items: center;
        gap: 6px;
        display: flex;
        border: none;
        cursor: pointer;
        position: relative;
        overflow: hidden; /* For overlay containment */
    }

    .listen-button.icon-only {
        width: auto;
        padding: 0 10px;
        gap: 4px;
    }

    .listen-button.icon-only .listen-icon {
        gap: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .listen-button.icon-only .listen-icon svg {
        width: 16px;
        height: 16px;
    }

    .listen-button:disabled {
        cursor: default;
        opacity: 0.8;
    }

    .listen-button.active::before,
    .listen-button.active:hover::before {
        background: transparent;
    }

    .listen-button.paused::before,
    .listen-button.paused:hover::before {
        background: transparent;
    }

    .listen-button.done {
        background-color: transparent;
        transition: none;
    }

    .listen-button.done .action-text-content {
        color: var(--foreground);
    }

    .listen-button.done .listen-icon svg rect,
    .listen-button.done .listen-icon svg path {
        fill: var(--foreground);
    }

    .listen-button.done:hover {
        background-color: transparent;
    }

    .listen-button:hover::before {
        background: var(--white-a20);
    }

    .listen-button::before {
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

    .listen-button::after {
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

    .listen-button.done::after {
        display: none;
    }

    /* Text-only variant for auth header login button */
    .listen-button.text-link {
        width: auto;
        padding: 0 6px;
        background: transparent;
        border-radius: var(--radius-pill);
        transition: background var(--transition-duration-fast) var(--ease-css);
    }

    .listen-button.text-link::before,
    .listen-button.text-link::after {
        display: none;
    }

    .listen-button.text-link .action-text-content {
        color: var(--foreground);
        text-decoration: none;
    }

    /* Match Show/Hide hover background */
    .listen-button.text-link:hover {
        background: var(--gray-128-a40);
        border-radius: var(--radius-pill);
    }

    .header-actions {
        -webkit-app-region: no-drag;
        height: 26px;
        box-sizing: border-box;
        justify-content: flex-start;
        align-items: center;
        display: flex;
        gap: 6px;
        border-radius: var(--radius-pill);
        transition: background var(--transition-duration-fast) var(--ease-css);
        margin-left: 8px;
        padding: 2px 4px;
    }

    .header-actions:hover {
        background: var(--gray-128-a40);
        border-radius: var(--radius-pill);
    }

    .ask-action {
        margin-left: 4px;
    }

    .action-button,
    .action-text {
        padding-bottom: 1px;
        justify-content: center;
        align-items: center;
        gap: 10px;
        display: flex;
    }

    .action-text-content {
        color: var(--foreground);
        font-size: var(--text-caption);
        font-family: var(--font-sans);
        font-weight: 500;
        word-wrap: break-word;
        white-space: nowrap;
        background: transparent;
    }

    .icon-container {
        justify-content: flex-start;
        align-items: center;
        gap: 4px;
        display: flex;
    }

    .icon-container.ask-icons svg,
    .icon-container.showhide-icons svg {
        width: 12px;
        height: 12px;
    }

    .listen-icon svg {
        width: 12px;
        height: 11px;
        position: relative;
        top: 1px;
    }

    .icon-box {
        color: var(--foreground);
        font-size: var(--text-caption);
        font-family: var(--font-sans);
        font-weight: 500;
        background-color: var(--gray-128-a30);
        border-radius: var(--radius-quarter);
        width: 22px;
        height: 22px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 2px;
    }

    .settings-button {
        -webkit-app-region: no-drag;
        padding: 5px;
        border-radius: var(--radius-circle);
        background: transparent;
        transition: background var(--transition-duration-fast) var(--ease-css);
        color: var(--foreground);
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .settings-button:hover {
        background: var(--gray-128-a20);
    }
    .left-label {
        -webkit-app-region: no-drag;
        background-color: var(--blue-500-a50);
        color: var(--foreground);
        font-size: var(--text-small);
        font-weight: 600;
        height: 28px;
        border-radius: var(--radius-label);
        padding: 0 16px;
        border: none;
        cursor: pointer;
        opacity: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        white-space: nowrap;
        margin-right: 8px;
    }
    .settings-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 3px;
    }

    .settings-icon svg {
        width: 16px;
        height: 16px;
    }

    @keyframes audio-wave {
        0% {
            transform: scaleY(0.4);
        }
        25% {
            transform: scaleY(1);
        }
        50% {
            transform: scaleY(0.6);
        }
        75% {
            transform: scaleY(0.8);
        }
        100% {
            transform: scaleY(0.4);
        }
    }

    .wavy-animation path {
        animation: audio-wave var(--animation-duration-wave) var(--ease-css-in-out) infinite;
        transform-origin: center;
    }

    .wavy-animation path:nth-child(1) {
        animation-delay: -0.2s;
    }
    .wavy-animation path:nth-child(2) {
        animation-delay: -0.4s;
    }
    .wavy-animation path:nth-child(3) {
        animation-delay: -0.6s;
    }
    .wavy-animation path:nth-child(4) {
        animation-delay: -0.8s;
    }
    .wavy-animation path:nth-child(5) {
        animation-delay: -1s;
    }
    .wavy-animation path:nth-child(6) {
        animation-delay: -1.2s;
    }

    /* Water Drop Ripple - Replace the loading-dots styles */
    .water-drop-ripple {
        width: 12px;
        height: 11px;
        position: relative;
        top: 1px;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
    }

    .ripple-ring {
        position: absolute;
        border: 2px solid var(--white-a90);
        border-radius: var(--radius-circle);
        animation: water-ripple-pulse var(--animation-duration-ripple) infinite var(--ease-css-out);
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
            border-width: 1.5px;
        }
        70% {
            width: 24px;
            height: 24px;
            opacity: 0.6;
            border-width: 1px;
        }
        100% {
            width: 36px;
            height: 36px;
            opacity: 0;
            border-width: 0.5px;
        }
    }

    /* ────────────────[ GLASS BYPASS ]─────────────── */
    :host-context(body.has-glass) .header,
    :host-context(body.has-glass) .listen-button,
    :host-context(body.has-glass) .header-actions,
    :host-context(body.has-glass) .settings-button {
        background: transparent !important;
        filter: none !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
    }
    :host-context(body.has-glass) .icon-box {
        background: transparent !important;
        border: none !important;
    }

    :host-context(body.has-glass) .header::before,
    :host-context(body.has-glass) .header::after,
    :host-context(body.has-glass) .listen-button::before,
    :host-context(body.has-glass) .listen-button::after {
        display: none !important;
    }

    :host-context(body.has-glass) .header-actions:hover,
    :host-context(body.has-glass) .settings-button:hover,
    :host-context(body.has-glass) .listen-button:hover::before {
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

    :host-context(body.has-glass) .header,
    :host-context(body.has-glass) .listen-button,
    :host-context(body.has-glass) .header-actions,
    :host-context(body.has-glass) .settings-button,
    :host-context(body.has-glass) .icon-box {
        border-radius: 0 !important;
    }
    :host-context(body.has-glass) {
        animation: none !important;
        transition: none !important;
        transform: none !important;
        will-change: auto !important;
    }
`;
