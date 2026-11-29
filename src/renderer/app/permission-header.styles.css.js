import { css } from '../assets/lit-core-2.7.4.min.js';

export const permissionHeaderStyles = css`
    :host {
        display: block;
        transition:
            opacity var(--transition-duration-fast) var(--ease-css-out),
            transform var(--transition-duration-fast) var(--ease-css-out);
        will-change: opacity, transform;
    }

    :host(.sliding-out) {
        opacity: 0;
        transform: translateY(-20px);
    }

    :host(.hidden) {
        opacity: 0;
        pointer-events: none;
    }

    * {
        font-family: var(--font-helvetica-system);
        cursor: default;
        user-select: none;
        box-sizing: border-box;
    }

    .container {
        -webkit-app-region: no-drag;
        width: 950px;
        height: 750px;
        padding: 40px;
        background: linear-gradient(180deg, var(--navy-00010b-a90) 0%, var(--navy-0a0f2c-a85) 50%, var(--navy-11163a-a80) 100%);
        border: none;
        border-radius: 0;
        overflow: hidden;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        backdrop-filter: blur(20px);
    }

    /* Center radial glow */
    .container::before {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: 600px;
        height: 600px;
        transform: translate(-50%, -50%) scale(var(--glow-scale, 0));
        background: radial-gradient(circle, var(--blue-500-a15) 0%, var(--white-a0) 60%);
        pointer-events: none;
        border-radius: var(--radius-circle);
        opacity: 0.15;
        animation: glowIn var(--transition-duration-enter) var(--ease-css-out) 0.05s forwards;
    }

    @keyframes glowIn {
        to {
            transform: translate(-50%, -50%) scale(1);
        }
    }

    /* Close button */
    .close-button {
        -webkit-app-region: no-drag;
        position: absolute;
        top: 40px;
        right: 40px;
        width: 32px;
        height: 32px;
        background: transparent;
        border: none;
        color: var(--white-a70);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition:
            transform var(--transition-duration-instant) var(--ease-css),
            color var(--transition-duration-instant) var(--ease-css);
        z-index: 10;
        font-size: var(--text-lead);
        line-height: 1;
        padding: 0;
        animation: closeFadeIn var(--transition-duration-enter) var(--ease-css-out) 0.2s both;
    }

    @keyframes closeFadeIn {
        from {
            opacity: 0;
            transform: translateY(-20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .close-button:hover {
        transform: scale(1.1);
        color: var(--foreground);
    }

    .close-button:active {
        transform: scale(0.9);
    }

    /* Step content container with transitions */
    .step-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
        max-width: 600px;
        position: relative;
    }

    .step-content.entering {
        animation: stepSlideIn var(--transition-duration-fast) var(--ease-power1-out) forwards;
    }

    .step-content.exiting {
        animation: stepSlideOut var(--transition-duration-fast) var(--ease-power1-in) forwards;
    }

    @keyframes stepSlideIn {
        from {
            opacity: 0;
            transform: translateY(50px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    @keyframes stepSlideOut {
        from {
            opacity: 1;
            transform: translateY(0);
        }
        to {
            opacity: 0;
            transform: translateY(-50px);
        }
    }

    /* Logo medallion */
    .logo-medallion {
        width: 100px;
        height: 100px;
        background: var(--black);
        border: 2px solid var(--white-a20);
        border-radius: var(--radius-circle);
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 24px;
        box-shadow: var(--shadow-card);
        animation: logoSpringIn var(--transition-duration-enter) var(--ease-back-in-out) 0.15s forwards;
        transform: rotate(-180deg) scale(0);
    }

    @keyframes logoSpringIn {
        to {
            transform: rotate(0deg) scale(1);
        }
    }

    .logo-letter {
        color: var(--foreground);
        font-size: var(--text-display);
        font-weight: 700;
        letter-spacing: -1px;
    }

    .title {
        margin: 0 0 8px 0;
        text-align: center;
        font-size: var(--text-hero);
        font-weight: 700;
        letter-spacing: -0.5px;
        background: linear-gradient(135deg, var(--foreground), var(--indigo-100), var(--indigo-200));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        text-shadow: var(--shadow-text-glow);
        animation: titleFadeIn var(--transition-duration-reveal) var(--ease-css-out) 0.3s both;
    }

    @keyframes titleFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .subtitle {
        color: var(--white-a80);
        font-size: var(--text-lead);
        font-weight: 400;
        text-align: center;
        margin: 0 0 40px 0;
        line-height: 1.4;
        animation: subtitleFadeIn var(--transition-duration-reveal) var(--ease-css-out) 0.4s both;
    }

    @keyframes subtitleFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    /* Permission rows */
    .rows {
        display: flex;
        flex-direction: column;
        gap: 16px;
        width: 100%;
        animation: rowsFadeIn var(--transition-duration-reveal) var(--ease-css-out) 0.5s both;
    }

    @keyframes rowsFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .perm-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
        padding: 20px 24px;
        border-radius: var(--radius-xl);
        background: var(--white-a5);
        border: 1px solid var(--border);
    }

    .perm-right {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .perm-left {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;
    }

    .permission-icon {
        width: 28px;
        height: 28px;
        opacity: 0.9;
        flex-shrink: 0;
    }

    .check-icon {
        width: 28px;
        height: 28px;
        color: var(--success);
        flex-shrink: 0;
    }

    .perm-text {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .perm-title {
        color: var(--foreground);
        font-size: var(--text-heading);
        font-weight: 600;
        line-height: 1.2;
    }

    .perm-desc {
        color: var(--muted-foreground);
        font-size: var(--text-title);
        line-height: 1.3;
    }

    .cta-btn {
        -webkit-app-region: no-drag;
        white-space: nowrap;
        background: var(--background);
        color: var(--foreground);
        border: 1px solid var(--white-a25);
        border-radius: var(--radius-lg);
        font-size: var(--text-body);
        font-weight: 500;
        padding: 10px 20px;
        min-width: 120px;
        text-align: center;
        backdrop-filter: blur(25px);
        transition:
            transform var(--transition-duration-press) var(--ease-css),
            background var(--transition-duration-press) var(--ease-css),
            opacity var(--transition-duration-fast) var(--ease-css);
        cursor: pointer;
    }

    .cta-btn:hover:not(:disabled) {
        transform: translateY(-1px) scale(1.02);
        background: var(--gray-11-a66);
    }

    .cta-btn:active:not(:disabled) {
        transform: scale(0.98);
    }

    .cta-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    /* Commands step styles */
    .commands-list {
        display: flex;
        flex-direction: column;
        gap: 20px;
        width: 100%;
        animation: commandsFadeIn var(--transition-duration-reveal) var(--ease-css-out) 0.5s both;
    }

    @keyframes commandsFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .command-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
        padding: 16px 0;
        animation: commandRowSlideIn var(--transition-duration-enter) var(--ease-css-out) both;
    }

    .command-row:nth-child(1) {
        animation-delay: 0.6s;
    }
    .command-row:nth-child(2) {
        animation-delay: 0.7s;
    }
    .command-row:nth-child(3) {
        animation-delay: 0.8s;
    }
    .command-row:nth-child(4) {
        animation-delay: 0.9s;
    }

    @keyframes commandRowSlideIn {
        from {
            opacity: 0;
            transform: translateX(-20px);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }

    .command-left {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .command-title {
        color: var(--foreground);
        font-size: var(--text-heading);
        font-weight: 600;
        line-height: 1.2;
    }

    .command-desc {
        color: var(--muted-foreground);
        font-size: var(--text-title);
        line-height: 1.3;
    }

    .command-shortcuts {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .key-pill {
        background: var(--background);
        border: 1px solid var(--white-a25);
        border-radius: var(--radius-md);
        padding: 8px 12px;
        min-width: 32px;
        text-align: center;
        font-size: var(--text-body);
        font-weight: 500;
        color: var(--white-a90);
        backdrop-filter: blur(25px);
    }

    /* Bottom navigation */
    .bottom-nav {
        position: absolute;
        bottom: 40px;
        left: 40px;
        right: 40px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        pointer-events: none;
    }

    .nav-button {
        -webkit-app-region: no-drag;
        white-space: nowrap;
        background: var(--background);
        color: var(--foreground);
        border: 1px solid var(--white-a25);
        border-radius: var(--radius-lg);
        font-size: var(--text-body);
        font-weight: 500;
        padding: 10px 20px;
        min-width: 120px;
        text-align: center;
        backdrop-filter: blur(25px);
        transition:
            transform var(--transition-duration-press) var(--ease-css),
            background var(--transition-duration-press) var(--ease-css),
            opacity var(--transition-duration-fast) var(--ease-css);
        cursor: pointer;
        pointer-events: auto;
        animation: navButtonFadeIn var(--transition-duration-enter) var(--ease-css-out) 0.7s both;
    }

    @keyframes navButtonFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .nav-button:hover:not(:disabled) {
        transform: translateY(-2px) scale(1.04);
        background: var(--gray-11-a75);
        box-shadow: var(--shadow-lift);
        border-color: var(--white-a40);
    }

    .nav-button:active:not(:disabled) {
        transform: scale(0.98);
    }

    .nav-button:disabled {
        opacity: 0.4;
        cursor: not-allowed;
        pointer-events: none;
    }

    .continue-button {
        -webkit-app-region: no-drag;
        width: 100%;
        max-width: 300px;
        height: 48px;
        background: var(--green-500-a85);
        border: none;
        border-radius: var(--radius-xl);
        color: var(--foreground);
        font-size: var(--text-title);
        font-weight: 600;
        cursor: pointer;
        transition:
            transform var(--transition-duration-press) var(--ease-css),
            background var(--transition-duration-instant) var(--ease-css);
        position: relative;
        overflow: hidden;
        margin-top: 24px;
        animation: continueFadeIn var(--transition-duration-reveal) var(--ease-css-out) 0.7s both;
    }

    @keyframes continueFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .continue-button::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border-radius: var(--radius-xl);
        padding: 1px;
        background: linear-gradient(169deg, var(--white-a30) 0%, var(--white-a0) 50%, var(--white-a30) 100%);
        -webkit-mask:
            linear-gradient(var(--foreground) 0 0) content-box,
            linear-gradient(var(--foreground) 0 0);
        -webkit-mask-composite: destination-out;
        mask-composite: exclude;
        pointer-events: none;
    }

    .continue-button:hover:not(:disabled) {
        background: var(--success);
        transform: translateY(-1px) scale(1.02);
    }

    .continue-button:disabled {
        background: var(--white-a20);
        cursor: not-allowed;
    }

    .footnote {
        color: var(--muted-foreground);
        font-size: var(--text-body);
        line-height: 1.4;
        text-align: center;
        margin-top: 16px;
        animation: footnoteFadeIn var(--transition-duration-reveal) var(--ease-css-out) 0.8s both;
    }

    @keyframes footnoteFadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    /* ────────────────[ GLASS BYPASS ]─────────────── */
    :host-context(body.has-glass) .container,
    :host-context(body.has-glass) .cta-btn,
    :host-context(body.has-glass) .continue-button,
    :host-context(body.has-glass) .close-button,
    :host-context(body.has-glass) .nav-button,
    :host-context(body.has-glass) .key-pill {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        filter: none !important;
        backdrop-filter: none !important;
    }

    :host-context(body.has-glass) .container::before,
    :host-context(body.has-glass) .continue-button::after {
        display: none !important;
    }

    :host-context(body.has-glass) .cta-btn:hover,
    :host-context(body.has-glass) .continue-button:hover,
    :host-context(body.has-glass) .close-button:hover,
    :host-context(body.has-glass) .nav-button:hover {
        background: transparent !important;
    }

    :host-context(body.has-glass) .logo-medallion {
        background: transparent !important;
        border: 2px solid var(--white-a20) !important;
    }
`;
