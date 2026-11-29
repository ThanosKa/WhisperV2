import { css } from '../assets/lit-core-2.7.4.min.js';

export const listenViewStyles = css`
    :host {
        display: block;
        width: 400px;
        max-width: 400px;
        min-width: 400px;
        /* Dynamic height: starts at 250px, grows to 500px based on content */
        min-height: 250px;
        max-height: 500px;
        transform: translate3d(0, 0, 0);
        backface-visibility: hidden;
        transition:
            transform var(--transition-duration-base) var(--ease-power4-out),
            opacity var(--transition-duration-base) var(--ease-css-out);
        will-change: transform, opacity;
        box-sizing: border-box;
    }

    :host(.hiding) {
        animation: slideUp var(--transition-duration-slow) var(--ease-sharp) forwards;
    }

    :host(.showing) {
        animation: slideDown var(--transition-duration-drop) var(--ease-back-out) forwards;
    }

    :host(.hidden) {
        opacity: 0;
        transform: translateY(-150%) scale(0.85);
        pointer-events: none;
    }

    * {
        font-family: var(--font-helvetica-system);
        cursor: default;
        user-select: none;
    }

    /* Allow text selection in insights responses */
    .insights-container,
    .insights-container *,
    .markdown-content {
        user-select: text !important;
        cursor: text !important;
    }

    /* highlight.js styles */
    .insights-container pre {
        background: var(--black-a40) !important;
        border-radius: var(--radius-lg) !important;
        padding: 12px !important;
        margin: 8px 0 !important;
        overflow-x: auto !important;
        border: 1px solid var(--border) !important;
        white-space: pre !important;
        word-wrap: normal !important;
        word-break: normal !important;
    }

    .insights-container code {
        font-family: var(--font-mono) !important;
        font-size: var(--text-label) !important;
        background: transparent !important;
        white-space: pre !important;
        word-wrap: normal !important;
        word-break: normal !important;
    }

    .insights-container pre code {
        white-space: pre !important;
        word-wrap: normal !important;
        word-break: normal !important;
        display: block !important;
    }

    .insights-container p code {
        background: var(--border) !important;
        padding: 2px 4px !important;
        border-radius: var(--radius-xs) !important;
        color: var(--syntax-gold) !important;
    }

    .hljs-keyword {
        color: var(--syntax-pink) !important;
    }

    .hljs-string {
        color: var(--syntax-yellow) !important;
    }

    .hljs-comment {
        color: var(--syntax-comment) !important;
    }

    .hljs-number {
        color: var(--syntax-purple) !important;
    }

    .hljs-function {
        color: var(--syntax-green) !important;
    }

    .hljs-title {
        color: var(--syntax-green) !important;
    }

    .hljs-variable {
        color: var(--syntax-cyan) !important;
    }

    .hljs-built_in {
        color: var(--syntax-orange) !important;
    }

    .hljs-attr {
        color: var(--syntax-green) !important;
    }

    .hljs-tag {
        color: var(--syntax-pink) !important;
    }

    .assistant-container {
        display: flex;
        flex-direction: column;
        color: var(--foreground);
        box-sizing: border-box;
        position: relative;
        background: var(--gray-11-a66);
        border: 1px solid var(--white-a40);
        overflow: hidden;
        border-radius: var(--radius-xl);
        width: 100%;
        /* Dynamic height: grows with content from 250px to 500px */
        min-height: 250px;
        max-height: 500px;
        height: auto;
    }

    .assistant-container::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border-radius: var(--radius-xl);
        padding: 1px;
        background: linear-gradient(169deg, var(--white-a15) 0%, var(--border) 50%, var(--white-a15) 100%);
        -webkit-mask:
            linear-gradient(var(--foreground) 0 0) content-box,
            linear-gradient(var(--foreground) 0 0);
        -webkit-mask-composite: destination-out;
        mask-composite: exclude;
        pointer-events: none;
    }

    .assistant-container::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 100%;
        background: var(--black-a15);
        box-shadow: var(--shadow-card);
        border-radius: var(--radius-xl);
        z-index: -1;
    }

    .top-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 16px;
        min-height: 32px;
        position: relative;
        z-index: 1;
        width: 100%;
        box-sizing: border-box;
        flex-shrink: 0;
        border-bottom: 1px solid var(--border);
    }

    .bar-left-text {
        color: var(--foreground);
        font-size: var(--text-small);
        font-family: var(--font-helvetica);
        font-weight: 500;
        position: relative;
        overflow: hidden;
        white-space: nowrap;
        flex: 1;
        min-width: 0;
        max-width: 200px;
    }

    .bar-left-text-content {
        display: inline-block;
        transition: transform var(--transition-duration-slow) var(--ease-css);
    }

    .bar-left-text-content.slide-in {
        animation: slideIn var(--transition-duration-slow) var(--ease-css) forwards;
    }

    .bar-controls {
        display: flex;
        gap: 4px;
        align-items: center;
        flex-shrink: 0;
        width: 200px;
        justify-content: flex-end;
        box-sizing: border-box;
        padding: 4px;
    }

    .toggle-button {
        display: flex;
        align-items: center;
        gap: 5px;
        background: transparent;
        color: var(--white-a90);
        border: none;
        outline: none;
        box-shadow: none;
        padding: 4px 8px;
        border-radius: var(--radius-control);
        font-size: var(--text-label);
        font-weight: 500;
        cursor: pointer;
        height: 24px;
        white-space: nowrap;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
        justify-content: center;
    }

    .toggle-button:hover {
        background: var(--border);
    }

    .toggle-button svg {
        flex-shrink: 0;
        width: 12px;
        height: 12px;
    }

    .copy-button {
        background: transparent;
        color: var(--white-a90);
        border: none;
        outline: none;
        box-shadow: none;
        padding: 4px;
        border-radius: var(--radius-xs);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 24px;
        height: 24px;
        flex-shrink: 0;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
        position: relative;
        overflow: hidden;
    }

    .copy-button:hover {
        background: var(--white-a15);
    }

    .copy-button svg {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        transition:
            opacity var(--transition-duration-base) var(--ease-css-in-out),
            transform var(--transition-duration-base) var(--ease-css-in-out);
    }

    .copy-button .check-icon {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.5);
    }

    .copy-button.copied .copy-icon {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.5);
    }

    .copy-button.copied .check-icon {
        opacity: 1;
        transform: translate(-50%, -50%) scale(1);
    }

    .preset-select {
        background: var(--gray-11-a80);
        color: var(--white-a90);
        border: 1px solid var(--white-a20);
        border-radius: var(--radius-control);
        padding: 4px 8px;
        font-size: var(--text-label);
        font-weight: 500;
        font-family: var(--font-helvetica);
        cursor: pointer;
        outline: none;
        min-width: 120px;
        height: 24px;
        transition: all var(--transition-duration-fast) var(--ease-css);
        appearance: none;
        background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.6)' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6,9 12,15 18,9'%3e%3c/polyline%3e%3c/svg%3e");
        background-repeat: no-repeat;
        background-position: right 6px center;
        background-size: 12px;
        padding-right: 24px;
    }

    .preset-select:hover {
        background: var(--gray-11-a90);
        border-color: var(--white-a30);
        color: var(--foreground);
    }

    .preset-select:focus {
        border-color: var(--white-a40);
        box-shadow: var(--shadow-outline);
    }

    .preset-select option {
        background: var(--black-a90);
        color: var(--white-a90);
        padding: 8px;
        font-size: var(--text-label);
        font-family: var(--font-helvetica);
    }

    .preset-select option:hover,
    .preset-select option:focus {
        background: var(--border);
        color: var(--foreground);
    }

    .timer {
        font-family: var(--font-mono-mac);
        font-size: var(--text-tiny);
        color: var(--white-a70);
    }

    /* Bouncing dots animation for listening state */
    .listening-dots {
        position: absolute;
        bottom: 8px;
        right: 12px;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        z-index: 10;
    }

    .listening-dot {
        width: 4px;
        height: 4px;
        background: var(--white-a90);
        border-radius: var(--radius-circle);
        animation: typing-bounce var(--animation-duration-bounce) var(--ease-css-in-out) infinite;
    }

    .listening-dot:nth-child(1) {
        animation-delay: 0s;
    }

    .listening-dot:nth-child(2) {
        animation-delay: 0.2s;
    }

    .listening-dot:nth-child(3) {
        animation-delay: 0.4s;
    }

    @keyframes typing-bounce {
        0%,
        60%,
        100% {
            transform: translateY(0);
            opacity: 0.4;
        }
        30% {
            transform: translateY(-8px);
            opacity: 1;
        }
    }

    /* ────────────────[ GLASS BYPASS ]─────────────── */
    :host-context(body.has-glass) .assistant-container,
    :host-context(body.has-glass) .top-bar,
    :host-context(body.has-glass) .toggle-button,
    :host-context(body.has-glass) .copy-button,
    :host-context(body.has-glass) .preset-select,
    :host-context(body.has-glass) .transcription-container,
    :host-context(body.has-glass) .insights-container,
    :host-context(body.has-glass) .stt-message,
    :host-context(body.has-glass) .outline-item,
    :host-context(body.has-glass) .request-item,
    :host-context(body.has-glass) .markdown-content,
    :host-context(body.has-glass) .insights-container pre,
    :host-context(body.has-glass) .insights-container p code,
    :host-context(body.has-glass) .insights-container pre code {
        background: transparent !important;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        filter: none !important;
        backdrop-filter: none !important;
    }

    :host-context(body.has-glass) .assistant-container::before,
    :host-context(body.has-glass) .assistant-container::after {
        display: none !important;
    }

    :host-context(body.has-glass) .toggle-button:hover,
    :host-context(body.has-glass) .copy-button:hover,
    :host-context(body.has-glass) .preset-select:hover,
    :host-context(body.has-glass) .outline-item:hover,
    :host-context(body.has-glass) .request-item.clickable:hover,
    :host-context(body.has-glass) .markdown-content:hover {
        background: transparent !important;
        transform: none !important;
    }

    :host-context(body.has-glass) .transcription-container::-webkit-scrollbar-track,
    :host-context(body.has-glass) .transcription-container::-webkit-scrollbar-thumb,
    :host-context(body.has-glass) .insights-container::-webkit-scrollbar-track,
    :host-context(body.has-glass) .insights-container::-webkit-scrollbar-thumb {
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

    /* Exception: Allow bouncing dots animation even in glass mode */
    :host-context(body.has-glass) .listening-dot {
        animation: typing-bounce var(--animation-duration-bounce) var(--ease-css-in-out) infinite !important;
    }

    :host-context(body.has-glass) .assistant-container,
    :host-context(body.has-glass) .stt-message,
    :host-context(body.has-glass) .toggle-button,
    :host-context(body.has-glass) .copy-button,
    :host-context(body.has-glass) .preset-select {
        border-radius: 0 !important;
    }

    :host-context(body.has-glass) ::-webkit-scrollbar,
    :host-context(body.has-glass) ::-webkit-scrollbar-track,
    :host-context(body.has-glass) ::-webkit-scrollbar-thumb {
        background: transparent !important;
        width: 0 !important;
    }
`;
