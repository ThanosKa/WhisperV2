import { css } from '../assets/lit-core-2.7.4.min.js';

export const recoveryToastStyles = css`
    :host {
        display: block;
        width: 100%;
        height: 100%;
    }

    .recovery-toast {
        width: 100%;
        height: 100%;
        background: var(--gray-18-a85);
        border: 1px solid var(--white-a25);
        border-radius: var(--radius-panel);
        padding: 16px;
        box-shadow: var(--shadow-toast);
        backdrop-filter: blur(10px);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        font-family: var(--font-sans);
        box-sizing: border-box;
        animation: slideInUp var(--transition-duration-slow) var(--ease-css-out);
    }

    .recovery-toast.fade-out {
        animation: fadeOut var(--transition-duration-slow) var(--ease-css-out) forwards;
    }

    .header {
        display: flex;
        justify-content: space-between;
        align-items: center;
    }

    .header-content {
        display: flex;
        align-items: center;
        flex: 1;
        min-width: 0;
    }

    .status-dot {
        width: 8px;
        height: 8px;
        background: var(--warning);
        border-radius: var(--radius-circle);
        margin-right: 10px;
        flex-shrink: 0;
        animation: pulse var(--animation-duration-breathe) var(--ease-css-in-out) infinite;
    }

    @keyframes pulse {
        0%, 100% {
            opacity: 1;
        }
        50% {
            opacity: 0.5;
        }
    }

    .text-group {
        flex: 1;
        min-width: 0;
    }

    .title {
        color: var(--white-a95);
        font-size: var(--text-small);
        font-weight: 500;
        line-height: 1.2;
    }

    .session-name {
        color: var(--white-a50);
        font-size: var(--text-caption);
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .close-btn {
        background: var(--white-a5);
        border: none;
        color: var(--white-a40);
        cursor: pointer;
        padding: 0;
        width: 22px;
        height: 22px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-md);
        transition: all var(--transition-duration-base);
        font-family: var(--font-sans);
        font-size: var(--text-lead);
        line-height: 1;
        flex-shrink: 0;
    }

    .close-btn:hover {
        color: var(--foreground);
        background: var(--border);
    }

    .actions {
        display: flex;
        justify-content: space-between;
        gap: 8px;
    }

    .action-btn {
        flex: 0 0 auto;
        min-width: 80px;
        height: 28px;
        padding: 0 16px;
        border-radius: var(--radius-window);
        border: none;
        font-size: var(--text-caption);
        font-weight: 600;
        cursor: pointer;
        transition: all var(--transition-duration-fast);
        text-transform: uppercase;
        letter-spacing: 0.3px;
        font-family: var(--font-sans);
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        overflow: hidden;
    }

    .action-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .resume-btn {
        background: var(--border);
        color: var(--foreground);
        border: 1px solid var(--white-a20);
    }

    .resume-btn.loading {
        color: var(--white-a70);
    }

    .resume-btn:hover:not(:disabled) {
        background: var(--white-a20);
        border-color: var(--white-a30);
    }

    .finalize-btn {
        background: transparent;
        color: var(--white-a70);
        border: 1px solid var(--white-a15);
    }

    .finalize-btn:hover:not(:disabled) {
        color: var(--white-a90);
        border-color: var(--white-a25);
    }

    .ripple {
        position: absolute;
        border-radius: var(--radius-circle);
        background: var(--white-a50);
        transform: scale(0);
        animation: ripple-animation var(--transition-duration-ripple) var(--ease-css-out);
        pointer-events: none;
    }

    @keyframes ripple-animation {
        to {
            transform: scale(4);
            opacity: 0;
        }
    }

    .resume-spinner {
        width: 16px;
        height: 16px;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .resume-spinner .spinner-ring {
        position: absolute;
        border: 2px solid var(--white-a90);
        border-radius: var(--radius-circle);
        animation: resume-spinner-pulse var(--animation-duration-ripple) infinite var(--ease-css-out);
    }

    .resume-spinner .spinner-ring:nth-child(1) {
        animation-delay: 0s;
    }
    .resume-spinner .spinner-ring:nth-child(2) {
        animation-delay: 0.6s;
    }
    .resume-spinner .spinner-ring:nth-child(3) {
        animation-delay: 1.2s;
    }
    .resume-spinner .spinner-ring:nth-child(4) {
        animation-delay: 1.8s;
    }

    @keyframes resume-spinner-pulse {
        0% {
            width: 4px;
            height: 4px;
            opacity: 1;
            border-width: 1.5px;
        }
        70% {
            width: 20px;
            height: 20px;
            opacity: 0.6;
            border-width: 1px;
        }
        100% {
            width: 30px;
            height: 30px;
            opacity: 0;
            border-width: 0.5px;
        }
    }

    @keyframes slideInUp {
        from {
            opacity: 0;
            transform: translateY(10px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    @keyframes fadeOut {
        to {
            opacity: 0;
            transform: scale(0.95);
        }
    }
`;
