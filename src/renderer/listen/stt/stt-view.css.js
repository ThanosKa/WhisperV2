import { css } from '../../assets/lit-core-2.7.4.min.js';

export const sttViewStyles = css`
    :host {
        display: block;
        width: 100%;
    }

    /* Inherit font styles from parent */

    .transcription-container {
        overflow-y: auto;
        padding: 12px 12px 16px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        /* Dynamic sizing: grows with content, scrolls when exceeds window */
        min-height: 200px; /* Minimum for empty state */
        max-height: 450px; /* Leave room for top bar */
        height: auto;
        position: relative;
        z-index: 1;
        flex: 1;
        box-sizing: border-box;
    }

    /* Visibility handled by parent component */

    .transcription-container::-webkit-scrollbar {
        width: 8px;
    }
    .transcription-container::-webkit-scrollbar-track {
        background: var(--black-a10);
        border-radius: var(--radius-sm);
    }
    .transcription-container::-webkit-scrollbar-thumb {
        background: var(--white-a30);
        border-radius: var(--radius-sm);
    }
    .transcription-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a50);
    }

    .stt-message {
        padding: 8px 36px 8px 12px;
        border-radius: var(--radius-xl);
        max-width: 80%;
        word-wrap: break-word;
        word-break: break-word;
        line-height: 1.5;
        font-size: var(--text-small);
        margin-bottom: 4px;
        box-sizing: border-box;
        position: relative;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
        user-select: text;
        cursor: text;
    }

    .stt-message.them {
        background: var(--border);
        color: var(--white-a90);
        align-self: flex-start;
        border-bottom-left-radius: var(--radius-sm);
        margin-right: auto;
    }

    .stt-message.them:hover {
        background: var(--white-a15);
    }

    .stt-message.me {
        background: var(--system-blue-a80);
        color: var(--foreground);
        align-self: flex-end;
        border-bottom-right-radius: var(--radius-sm);
        margin-left: auto;
    }

    .stt-message.me:hover {
        background: var(--system-blue-a90);
    }

    /* Hover state for messages to show copy button */
    .stt-message:hover .msg-copy-button {
        opacity: 1;
        pointer-events: auto;
    }

    /* Per-message copy button - matching AskView styles */
    .msg-copy-button {
        position: absolute;
        top: 8px;
        right: 8px;
        background: var(--black-a80);
        border: 1px solid var(--white-a30);
        border-radius: var(--radius-sm);
        padding: 4px;
        cursor: pointer !important;
        opacity: 0;
        pointer-events: none;
        transition:
            opacity var(--transition-duration-base) var(--ease-css),
            background-color var(--transition-duration-fast) var(--ease-css);
        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        z-index: 10;
        user-select: none;
    }

    .msg-copy-button:hover {
        background: var(--black-a90);
    }

    /* Match header copy button behavior on copy (icon swap only, no green bg) */
    .msg-copy-button.copied {
        background: var(--black-a80);
    }

    .msg-copy-button svg {
        width: 12px;
        height: 12px;
        color: var(--white-a90);
        transition:
            opacity var(--transition-duration-base) var(--ease-css),
            transform var(--transition-duration-base) var(--ease-css);
        cursor: pointer !important;
        pointer-events: none;
    }

    .msg-copy-button .check-icon {
        opacity: 0;
        transform: scale(0.5);
        position: absolute;
    }

    .msg-copy-button.copied .copy-icon {
        opacity: 0;
        transform: scale(0.5);
    }

    .msg-copy-button.copied .check-icon {
        opacity: 1;
        transform: scale(1);
    }

    .empty-state {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100px;
        color: var(--muted-foreground);
        font-size: var(--text-caption);
    }

    /* STT Quota Exceeded Message */
    .quota-exceeded-message {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px 20px;
        text-align: center;
        min-height: 150px;
    }

    .quota-title {
        font-weight: 600;
        font-size: var(--text-body);
        margin-bottom: 8px;
        color: var(--red-400);
    }

    .quota-text {
        font-size: var(--text-caption);
        margin-bottom: 12px;
        color: var(--muted-foreground);
    }

    .quota-cta {
        font-size: var(--text-caption);
        color: var(--muted-foreground);
    }

    .upgrade-link {
        color: var(--blue-4dabf7);
        text-decoration: underline;
        cursor: pointer;
        transition: color var(--transition-duration-fast) var(--ease-css);
    }

    .upgrade-link:hover {
        color: var(--blue-74c0fc);
    }
`;
