import { css } from '../../renderer/assets/lit-core-2.7.4.min.js';

export const styles = css`
    :host {
        display: block;
        width: 100%;
        height: 100%;
        color: var(--foreground);
        transform: translate3d(0, 0, 0);
        backface-visibility: hidden;
        transition:
            transform var(--transition-duration-base) var(--ease-power4-out),
            opacity var(--transition-duration-base) var(--ease-css-out);
        will-change: transform, opacity;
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

    @keyframes slideUp {
        0% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0px);
        }
        30% {
            opacity: 0.7;
            transform: translateY(-20%) scale(0.98);
            filter: blur(0.5px);
        }
        70% {
            opacity: 0.3;
            transform: translateY(-80%) scale(0.92);
            filter: blur(1.5px);
        }
        100% {
            opacity: 0;
            transform: translateY(-150%) scale(0.85);
            filter: blur(2px);
        }
    }

    @keyframes slideDown {
        0% {
            opacity: 0;
            transform: translateY(-150%) scale(0.85);
            filter: blur(2px);
        }
        30% {
            opacity: 0.5;
            transform: translateY(-50%) scale(0.92);
            filter: blur(1px);
        }
        65% {
            opacity: 0.9;
            transform: translateY(-5%) scale(0.99);
            filter: blur(0.2px);
        }
        70% {
            opacity: 0.98;
            transform: translateY(2%) scale(1.005);
            filter: blur(0px);
        }
        100% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0px);
        }
    }

    * {
        font-family: var(--font-system);
        cursor: default;
        user-select: none;
    }

    /* Allow text selection in assistant responses (no I-beam cursor) */
    .response-container,
    .response-container * {
        user-select: text !important;
        /* Do not force text cursor; keep default so no hover cursor change */
    }

    /* Override cursor for interactive elements */
    .response-container button,
    .response-container .copy-button,
    .response-container .msg-copy-button,
    .response-container .line-copy-button,
    .response-container a {
        cursor: pointer !important;
    }

    .response-container .code-chrome {
        background: var(--black-a40) !important;
        border-radius: var(--radius-lg) !important;
        margin: 8px 0 !important;
        overflow-x: auto !important;
        border: 1px solid var(--border) !important;
    }

    .response-container .code-bar {
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        background: var(--black-a60) !important;
        padding: 6px 12px !important;
        font-size: var(--text-label) !important;
        color: var(--white-a70) !important;
        font-family: var(--font-mono) !important;
        border-bottom: 1px solid var(--border) !important;
    }

    .response-container .code-lang {
        color: var(--white-a80) !important;
        font-weight: 500 !important;
        text-transform: uppercase !important;
        letter-spacing: 0.5px !important;
        flex: 1 !important; /* Take available space */
    }

    .response-container .code-copy {
        all: unset !important;
        cursor: pointer !important;
        padding: 3px 8px !important;
        border-radius: var(--radius-sm) !important;
        background: var(--border) !important;
        color: var(--foreground) !important;
        font-size: var(--text-tiny) !important;
        font-family: var(--font-mono) !important;
        transition: background-color var(--transition-duration-fast) var(--ease-css) !important;
    }

    .response-container .code-copy:hover {
        background: var(--white-a20) !important;
    }

    .response-container .code-chrome pre {
        margin: 0 !important;
        padding: 12px !important;
        background: transparent !important;
        border: none !important;
        border-radius: 0 !important;
        overflow-x: auto !important;
        white-space: pre !important;
        word-wrap: normal !important;
        word-break: normal !important;
    }

    .response-container code {
        font-family: var(--font-mono) !important;
        font-size: var(--text-label) !important;
        background: transparent !important;
        white-space: pre !important;
        word-wrap: normal !important;
        word-break: normal !important;
    }

    .response-container pre code {
        white-space: pre !important;
        word-wrap: normal !important;
        word-break: normal !important;
        display: block !important;
    }

    .response-container p code {
        background: var(--border) !important;
        padding: 2px 4px !important;
        border-radius: var(--radius-xs) !important;
        color: var(--foreground) !important;
    }

    /* White-only syntax highlighting - no more yellow! */
    .hljs-keyword,
    .hljs-string,
    .hljs-comment,
    .hljs-number,
    .hljs-function,
    .hljs-variable,
    .hljs-built_in,
    .hljs-title,
    .hljs-attr,
    .hljs-tag {
        color: var(--foreground) !important;
    }

    /* Bold white for emphasis */
    .hljs-strong {
        color: var(--foreground) !important;
        font-weight: 600 !important;
    }

    .ask-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        width: 100%;
        background: var(--background);
        border-radius: var(--radius-md);
        border: 1px solid var(--white-a40);
        backdrop-filter: blur(25px);
        box-sizing: border-box;
        position: relative;
        // overflow: hidden;
    }

    .ask-container::before {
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
        filter: blur(10px);
        z-index: -1;
    }

    .response-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        background: transparent;
        border-bottom: 1px solid var(--white-a15);
        border-radius: var(--radius-md) var(--radius-md) 0 0;
        flex-shrink: 0;
        height: 40px;
        box-sizing: border-box;
    }

    /* "Thinking..." state: make header match the "Ask anything" input box by hiding the border */
    .response-header:has(+ .response-container:empty:not(.hidden)) {
        border-bottom: none;
    }

    .response-header.hidden {
        display: none;
    }

    .header-left {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
    }

    .response-icon {
        width: 20px;  
        height: 240x 
        background: none;  
        border-radius: 0;  
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }

    .response-icon svg {
        width: 16px; 
        height: 16px;  
        stroke: var(--white-a90);
    }

    .emoji-icon {
        font-size: var(--text-title);
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .response-label {
        font-size: var(--text-reading);  
        font-weight: 500;
        color: var(--white-a90);
        white-space: nowrap;
        position: relative;
        overflow: hidden;
    }

    .response-label.animating {
        animation: fadeInOut var(--transition-duration-slow) var(--ease-css-in-out);
    }

    @keyframes fadeInOut {
        0% {
            opacity: 1;
            transform: translateY(0);
        }
        50% {
            opacity: 0;
            transform: translateY(-10px);
        }
        100% {
            opacity: 1;
            transform: translateY(0);
        }
    }

    /* Proper pulsing animation - scale based */
    .response-label.pulsing {
        animation: pulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    /* Thinking slide-in animation */
    .response-label.thinking-slide-in {
        animation: thinkingSlideIn var(--transition-duration-enter) var(--ease-css-out);
    }

    @keyframes thinkingSlideIn {
        0% {
            opacity: 0;
            transform: translateY(-10px);
        }
        100% {
            opacity: 1;
            transform: translateY(0);
        }
    }

    #textInput.pulsing::placeholder {
        animation: pulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    @keyframes pulse {
        0%,
        100% {
            transform: scale(1);
            opacity: 1;
        }
        50% {
            transform: scale(1.05);
            opacity: 0.8;
        }
    }

    /* Thinking dots animation - real dots, not text */
    .thinking-dots {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 8px;
    }

    .thinking-dot {
        width: 6px;
        height: 6px;
        background: var(--foreground);
        border-radius: var(--radius-circle);
        animation: bounce var(--animation-duration-bounce) infinite var(--ease-css-in-out) both;
    }

    .thinking-dot:nth-child(1) {
        animation-delay: -0.32s;
    }

    .thinking-dot:nth-child(2) {
        animation-delay: -0.16s;
    }

    .thinking-dot:nth-child(3) {
        animation-delay: 0s;
    }

    @keyframes bounce {
        0%, 80%, 100% {
            transform: scale(0);
        }
        40% {
            transform: scale(1);
        }
    }

    /* CSS Styles */
.thinking-single {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-left: 8px;
}

.thinking-single-dot {
    width: 8px;
    height: 8px;
    background: var(--foreground);
    border-radius: var(--radius-circle);
    animation: thinkingSinglePulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
}

@keyframes thinkingSinglePulse {
    0%, 100% {
        opacity: 0.3;
        transform: scale(1);
    }
    50% {
        opacity: 1;
        transform: scale(1.4);
    }
}

    .header-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1;
        justify-content: flex-end;
    }

    .question-text {
        font-size: var(--text-small);
        color: var(--foreground);
        background: var(--white-a5);
        border: 1px solid var(--white-a15);
        border-radius: var(--radius-sm);
        padding: 4px 8px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 300px;
        margin-right: 8px;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
    }

    .question-text:hover {
        background: var(--border);
    }

    .header-controls {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-shrink: 0;
    }

    .copy-button {
        background: var(--white-a5);
        color: var(--gray-180-a80);
        border: 1px solid var(--white-a15);
        padding: 4px;
        border-radius: var(--radius-xs);
        cursor: pointer !important;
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
        background: var(--border);
    }

    .copy-button svg {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        transition:
            opacity var(--transition-duration-base) var(--ease-css-in-out),
            transform var(--transition-duration-base) var(--ease-css-in-out);
        cursor: pointer !important;
        pointer-events: none;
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

    /* Stop button active state */
    .copy-button.stop-active {
        background: var(--red-500-a10);
        border: 1px solid var(--red-500-a30);
        color: var(--red-400);
    }

    .copy-button.stop-active:hover {
        background: var(--red-500-a20);
    }

    .close-button {
        background: var(--white-a5);
        color: var(--foreground);
        border: none;
        padding: 4px;
        border-radius: var(--radius-2xl);
        outline: 1px var(--white-a30) solid;
        outline-offset: -1px;
        backdrop-filter: blur(0.5px);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
    }

    .close-button:hover {
        background: var(--border);
        color: var(--foreground);
    }

    .response-container {
        flex: 1;
        padding: 16px;
        padding-left: 48px;
        overflow-y: auto;
        font-size: var(--text-body);
        line-height: 1.6;
        background: transparent;
        min-height: 0;
        // max-height: 70vh;
        max-height: 500px;
        position: relative;
    }

    /* Chat thread */
    .response-container .msg {
        display: flex;
        gap: 8px;
        margin-bottom: 10px;
        align-items: flex-start;
        animation: messageSlideIn var(--transition-duration-enter) var(--ease-power3-out);
        position: relative;
        padding-bottom: 28px;
    }
    
    /* Hover state for messages to show copy button */
    .response-container .msg:hover .msg-copy-button {
        opacity: 1;
        pointer-events: auto;
    }
    
    /* Per-message copy button */
    .msg-copy-button {
        position: absolute;
        bottom: 0;
        left: 0;
        background: var(--black-a80);
        border: 1px solid var(--white-a30);
        border-radius: var(--radius-sm);
        padding: 4px;
        cursor: pointer !important;
        opacity: 0;
        pointer-events: none;
        transition: opacity var(--transition-duration-base) var(--ease-css), background-color var(--transition-duration-fast) var(--ease-css);
        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        z-index: 10;
    }
    
    /* Align copy button below message, on left side for both user and assistant */
    .response-container .msg-user .msg-copy-button,
    .response-container .msg-assistant .msg-copy-button {
        bottom: 0;
        left: 0;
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
        transition: opacity var(--transition-duration-base) var(--ease-css), transform var(--transition-duration-base) var(--ease-css);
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
    .response-container .msg-user {
        justify-content: flex-end;
    }
    .response-container .msg-assistant {
        justify-content: flex-start;
        flex-direction: column;
    }
    .response-container .msg-avatar { display: none; }
    .response-container .msg-user .msg-avatar {
        order: 2;
    }
    .response-container .msg-bubble { background: transparent; border: none; padding: 0; }
    .response-container .msg-content { overflow: visible; margin: 6px 0; }
    
    .response-container .msg-assistant .msg-content {
        box-sizing: border-box;
    }

    /* User message wrapper - flex column container */
    .response-container .msg-user-wrapper {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
    }
    
    /* User message bubble styling */
    .response-container .msg-user-bubble {
        background: var(--white-a5);
        border: 1px solid var(--white-a15);
        border-radius: var(--radius-xl);
        padding: 8px 12px;
        max-width: 300px;
        word-wrap: break-word;
        color: var(--white-a95);
    }
    
    /* Screenshot indicator below user messages */
    .screenshot-indicator {
        font-size: var(--text-label);
        color: var(--muted-foreground);
        margin-top: 4px;
        padding: 2px 0;
        cursor: pointer;
        transition: color var(--transition-duration-fast) var(--ease-css);
        user-select: none;
        display: block;
        text-align: right;
    }
    
    .screenshot-indicator:hover {
        color: var(--white-a90);
    }
    
    /* AI loading indicator */
    .response-container .loading-indicator {
        display: flex;
        align-items: center;
        padding: 8px 0;
    }
    
    /* Link styling inside AI response */
    .response-container a,
    .response-container a:visited {
        color: var(--blue-300);
        text-decoration: underline;
        cursor: pointer !important; /* override global text cursor */
    }
    .response-container a:hover {
        color: var(--blue-200);
        text-decoration: underline;
    }
    .response-container a:active {
        color: var(--blue-400);
    }

    /* Citation markers [1] enhanced as links */
    .citation-link {
        color: var(--blue-400) !important;
        text-decoration: none !important;
        font-size: var(--text-code);
        vertical-align: super;
        margin: 0 2px;
        opacity: 0.8;
        transition: all var(--transition-duration-base) var(--ease-css);
        font-weight: 600;
        cursor: pointer !important;
        display: inline-block;
        pointer-events: auto !important;
        line-height: 1;
        background: var(--blue-4a9eff-a10);
        padding: 0 2px;
        border-radius: var(--radius-xs);
    }

    .citation-link:hover {
        opacity: 1;
        color: var(--blue-300) !important;
        text-decoration: underline !important;
        background: var(--blue-400-a20);
    }

    /* Markdown Tables */
    .table-wrapper {
        position: relative;
        margin: 16px 0;
        width: 100%;
    }

    .table-copy {
        position: absolute;
        top: -32px;
        right: 0;
        background: var(--white-a5);
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        color: var(--zinc-400);
        font-size: var(--text-label);
        padding: 4px 8px;
        cursor: pointer;
        transition: all var(--transition-duration-base) var(--ease-css);
        opacity: 0;
        z-index: 10;
    }

    .table-wrapper:hover .table-copy {
        opacity: 1;
    }

    .table-copy:hover {
        background: var(--border);
        color: var(--foreground);
    }

    .msg-content table {
        width: 100%;
        border-collapse: collapse;
        margin: 0;
        font-size: var(--text-body);
        line-height: 1.5;
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        overflow: hidden;
        display: table;
    }

    .msg-content thead {
        background: var(--white-a5);
    }

    .msg-content th {
        padding: 10px 12px;
        text-align: left;
        font-weight: 600;
        color: var(--foreground);
        border-bottom: 1px solid var(--border);
        border-right: 1px solid var(--white-a5);
    }

    .msg-content td {
        padding: 8px 12px;
        border-bottom: 1px solid var(--white-a5);
        border-right: 1px solid var(--white-a5);
        color: var(--white-a80);
        vertical-align: top;
    }

    .msg-content th:last-child,
    .msg-content td:last-child {
        border-right: none;
    }

    .msg-content tr:last-child td {
        border-bottom: none;
    }

    .msg-content tr:hover td {
        background: var(--white-a0);
    }

    .search-globe-container {
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--white-a40);
    }

    .search-globe-container svg {
        width: 16px;
        height: 16px;
    }

    .response-container.hidden {
        display: none;
    }

    /* Ensure consistent height when response container is empty but visible */
    .response-container:empty {
        min-height: 0;
        padding: 0;
    }

    .response-container::-webkit-scrollbar {
        width: 6px;
    }

    .response-container::-webkit-scrollbar-track {
        background: var(--white-a5);
        border-radius: var(--radius-xs);
    }

    .response-container::-webkit-scrollbar-thumb {
        background: var(--white-a20);
        border-radius: var(--radius-xs);
    }

    .response-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a30);
    }

    .loading-dots {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 40px;
    }

    .loading-dot {
        width: 6px;
        height: 6px;
        background: var(--foreground);
        border-radius: var(--radius-circle);
        animation: pulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    /* Thinking state container */
    .thinking-container {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 20px;
        background: var(--background);
        border: 1px solid var(--white-a25);
        border-radius: var(--radius-md);
        height: 40px;
        font-size: var(--text-body);
        color: var(--foreground);
    }

    .thinking-text {
        color: var(--foreground);
        animation: thinking-pulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    .brain-icon {
        color: var(--foreground);
        width: 16px;
        height: 16px;
    }

    @keyframes thinking-pulse {
        0%,
        100% {
            opacity: 1;
        }
        50% {
            opacity: 0.5;
        }
    }

    .loading-dot:nth-child(1) {
        animation-delay: 0s;
    }

    .loading-dot:nth-child(2) {
        animation-delay: 0.2s;
    }

    .loading-dot:nth-child(3) {
        animation-delay: 0.4s;
    }

    @keyframes pulse {
        0%, 80%, 100% {
            opacity: 0.4;
            transform: scale(0.8) translateY(0);
        }
        40% {
            opacity: 1;
            transform: scale(1.2) translateY(-5px);
        }
    }

    .response-line {
        position: relative;
        padding: 2px 0;
        margin: 0;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
    }

    .response-line:hover {
        background: var(--white-a5);
        border-radius: var(--radius-sm);
    }

    .line-copy-button {
        position: absolute;
        left: -32px;
        top: 50%;
        transform: translateY(-50%);
        background: var(--border);
        border: 1px solid var(--white-a20);
        border-radius: var(--radius-xs);
        padding: 2px;
        cursor: pointer !important;
        opacity: 0;
        transition:
            opacity var(--transition-duration-fast) var(--ease-css),
            background-color var(--transition-duration-fast) var(--ease-css);
        display: flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
    }

    .response-line:hover .line-copy-button {
        opacity: 1;
    }

    .line-copy-button:hover {
        background: var(--white-a20);
    }

    .line-copy-button.copied {
        background: var(--green-28a745-a30);
    }

    .line-copy-button svg {
        width: 12px;
        height: 12px;
        stroke: var(--white-a90);
        cursor: pointer !important;
        pointer-events: none;
    }

    .text-input-container {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 12px 20px;
        height: 40px;
        background: transparent;
        border-top: 1px solid var(--white-a15);
        flex-shrink: 0;
        transition:
            opacity var(--transition-duration-instant) var(--ease-css-in-out),
            transform var(--transition-duration-instant) var(--ease-css-in-out);
        transform-origin: bottom;
        box-sizing: border-box;
    }

    .text-input-container.hidden {
        opacity: 0;
        transform: scaleY(0);
        padding: 0;
        height: 0;
        overflow: hidden;
        border-top: none;
    }

    .text-input-container.no-response {
        border-top: none;
    }

    #textInput {
        flex: 1;
        padding: 0;
        background: transparent;
        border: none;
        outline: none;
        color: var(--foreground);
        font-size: var(--text-reading);
        font-family: var(--font-helvetica);
        font-weight: 400;
    }

    #textInput::placeholder {
        color: var(--white-a50);
    }

    #textInput:focus {
        outline: none;
    }

    /* Character limit warning */
    .character-limit-warning {
        color: var(--destructive);
        font-size: var(--text-caption);
        background: transparent;
        padding: 4px 0;
        margin-top: 4px;
    }

    .response-line h1,
    .response-line h2,
    .response-line h3,
    .response-line h4,
    .response-line h5,
    .response-line h6 {
        color: var(--white-a95);
        margin: 16px 0 8px 0;
        font-weight: 600;
    }

    .response-line p {
        margin: 8px 0;
        color: var(--white-a90);
    }

    .response-line ul,
    .response-line ol {
        margin: 8px 0;
        padding-left: 20px;
    }

    .response-line li {
        margin: 4px 0;
        color: var(--white-a90);
    }

    .response-line code {
        background: var(--border);
        color: var(--white-a95);
        padding: 2px 6px;
        border-radius: var(--radius-sm);
        font-family: var(--font-mono-mac);
        font-size: var(--text-small);
    }

    .response-line pre {
        background: var(--white-a5);
        color: var(--white-a95);
        padding: 12px;
        border-radius: var(--radius-md);
        overflow-x: auto;
        margin: 12px 0;
        border: 1px solid var(--border);
    }

    .response-line pre code {
        background: none;
        padding: 0;
    }

    .response-line blockquote {
        border-left: 3px solid var(--white-a30);
        margin: 12px 0;
        padding: 8px 16px;
        background: var(--white-a5);
        color: var(--white-a80);
    }

    .interruption-indicator {
        border-top: 1px solid var(--white-a20);
        margin-top: 16px;
        padding-top: 8px;
        text-align: start; /* align text at the start */
        color: var(--white-a50);
        font-size: var(--text-caption);

        opacity: 0;
        animation: fadeIn var(--transition-duration-enter) var(--ease-css) forwards;
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    @keyframes messageSlideIn {
        from {
            opacity: 0;
            transform: translateY(10px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .empty-state {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        color: var(--white-a50);
        font-size: var(--text-body);
    }

    .btn-gap {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        gap: 4px;
    }

    /* ────────────────[ GLASS BYPASS ]─────────────── */
    :host-context(body.has-glass) .ask-container,
    :host-context(body.has-glass) .response-header,
    :host-context(body.has-glass) .response-icon,
    :host-context(body.has-glass) .copy-button,
    :host-context(body.has-glass) .close-button,
    :host-context(body.has-glass) .line-copy-button,
    :host-context(body.has-glass) .msg-copy-button,
    :host-context(body.has-glass) .text-input-container,
    :host-context(body.has-glass) .response-container pre,
    :host-context(body.has-glass) .response-container p code,
    :host-context(body.has-glass) .response-container pre code {
        background: transparent !important;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        filter: none !important;
        backdrop-filter: none !important;
    }

    :host-context(body.has-glass) .ask-container::before {
        display: none !important;
    }

    :host-context(body.has-glass) .copy-button:hover,
    :host-context(body.has-glass) .close-button:hover,
    :host-context(body.has-glass) .line-copy-button,
    :host-context(body.has-glass) .line-copy-button:hover,
    :host-context(body.has-glass) .msg-copy-button:hover,
    :host-context(body.has-glass) .response-line:hover,
    :host-context(body.has-glass) .msg:hover {
        background: transparent !important;
    }

    :host-context(body.has-glass) .response-container::-webkit-scrollbar-track,
    :host-context(body.has-glass) .response-container::-webkit-scrollbar-thumb {
        background: transparent !important;
    }

    .use-screen-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--gray-102-a30);
        color: var(--gray-204);
        border: 2px solid var(--gray-102);
        border-radius: var(--radius-3xl);
        font-size: var(--text-small);
        font-family: var(--font-helvetica);
        font-weight: 500;
        cursor: pointer;
        transition: all var(--transition-duration-overlay) var(--ease-css);
        padding: 0 8px;
        height: 32px;
        user-select: none;
        box-shadow: none;
    }

    .use-screen-btn.active {
        background: var(--blue-4a9eff-a10);
        border: 2px solid var(--blue-4a9eff);
        color: var(--blue-6bb6ff);
        box-shadow: var(--shadow-glow);
    }

    .use-screen-btn.inactive {
        background: var(--gray-102-a30);
        border: 2px solid var(--gray-102);
        color: var(--gray-204);
        box-shadow: none;
        opacity: 0.5;
    }

    .use-screen-btn.active:hover {
        background: var(--blue-4a9eff-a15);
        border-color: var(--blue-4dabf7);
        color: var(--blue-74c0fc);
        box-shadow: var(--shadow-glow-strong);
    }

    .use-screen-btn.inactive:hover {
        background: var(--gray-102-a40);
        border-color: var(--gray-119);
        color: var(--gray-221);
        opacity: 0.7;
    }

    .submit-btn,
    .clear-btn {
        display: flex;
        align-items: center;
        background: var(--white-a0);
        color: var(--foreground);
        border: none;
        border-radius: var(--radius-md);
        margin-left: 8px;
        font-size: var(--text-small);
        font-family: var(--font-helvetica);
        font-weight: 500;
        overflow: hidden;
        cursor: pointer;
        transition: background var(--transition-duration-fast);
        height: 32px;
        padding: 0 10px;
        box-shadow: none;
    }

    .submit-btn:disabled,
    .clear-btn:disabled {
        background: var(--gray-500);
        opacity: 0.5;
        cursor: not-allowed;
    }
    .submit-btn:hover,
    .clear-btn:hover {
        background: var(--border);
    }
    .btn-label {
        margin-right: 8px;
        display: flex;
        align-items: center;
        height: 100%;
    }
    .btn-icon {
        background: var(--border);
        border-radius: var(--radius-icon);
        display: flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
    }
    .btn-icon img,
    .btn-icon svg {
        width: 13px;
        height: 13px;
        display: block;
    }
    .header-clear-btn {
        background: transparent;
        border: none;
        display: flex;
        align-items: center;
        gap: 2px;
        cursor: pointer;
        padding: 0 2px;
    }
    .header-clear-btn .icon-box {
        color: var(--foreground);
        font-size: var(--text-caption);
        font-family: var(--font-helvetica);
        font-weight: 500;
        background-color: var(--border);
        border-radius: var(--radius-icon);
        width: 18px;
        height: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .header-clear-btn:hover .icon-box {
        background-color: var(--white-a20);
    }

    .ask-container.compact .response-header,
    .ask-container.compact .text-input-container {
        padding-top: 4px;
        padding-bottom: 4px;
        min-height: 0;
    }

    .ask-container.compact .response-container {
        padding-top: 0;
        padding-bottom: 0;
    }

    .ask-container.compact #textInput {
        padding: 4px 10px;
        font-size: var(--text-small);
    }

    /* Pulsing animations for UX flow - adapted from previous project */
    .response-label.pulsing {
        animation: textPulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    #textInput.pulsing::placeholder {
        animation: textPulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    /* Fix 2: Add smooth transition for thinking states */
    .response-label {
        transition: all var(--transition-duration-slow) var(--ease-css-in-out);
    }

    /* Text pulse animation - exact copy from previous project */
    @keyframes textPulse {
        0%,
        100% {
            opacity: 0.7;
        }
        50% {
            opacity: 1;
        }
    }

    .web-search-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        color: var(--zinc-400);
        border: none;
        cursor: pointer;
        transition: all var(--transition-duration-overlay) var(--ease-css);
        padding: 0 4px;
        height: 32px;
        user-select: none;
        margin-right: 4px;
    }

    .web-search-btn svg {
        width: 18px;
        height: 18px;
    }

    .web-search-btn.active {
        color: var(--blue-500);
        filter: var(--shadow-drop-glow);
    }

    .web-search-btn:hover {
        color: var(--foreground);
    }

    .web-search-btn.active:hover {
        color: var(--blue-400);
    }

    .search-status-simple {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0;
        animation: fadeIn var(--transition-duration-slow) var(--ease-css-out);
        margin: 4px 0 12px 0;
        width: 100%;
        max-width: 100%;
    }

    .shiny-text {
        background: linear-gradient(
            90deg,
            var(--white-a40) 0%,
            var(--white-a90) 50%,
            var(--white-a40) 100%
        );
        background-size: 200% 100%;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        animation: shiny var(--animation-duration-shine) infinite var(--ease-linear);
        display: inline;
    }

    @keyframes shiny {
        0% {
            background-position: 100% 0;
        }
        100% {
            background-position: -100% 0;
        }
    }

    .search-status-content {
        display: flex;
        flex-direction: column;
        gap: 4px;
        color: var(--zinc-400);
        font-size: var(--text-reading); /* Slightly bigger */
        font-weight: 400;
        width: 100%;
    }

    .search-status-main {
        display: block;
        line-height: 1.5;
        width: 100%;
    }

    .search-globe-container.pulsing {
        animation: pulse var(--animation-duration-pulse) var(--ease-css-in-out) infinite;
    }

    @keyframes pulse {
        0%,
        100% {
            transform: scale(1);
            opacity: 1;
        }
        50% {
            transform: scale(1.15);
            opacity: 0.7;
        }
    }

    .search-status-text-base {
        display: inline;
        font-size: var(--text-reading); /* Slightly bigger */
        color: var(--zinc-400);
    }

    .search-query-text {
        display: inline;
        font-size: var(--text-reading); /* Slightly bigger */
        font-weight: 500;
        color: var(--foreground);
    }

    .search-globe-container {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--zinc-400); /* Grayish globe to match muted typography */
        margin-right: 8px;
        vertical-align: middle;
        margin-top: -2px;
    }

    .search-globe-container svg {
        width: 16px; /* Slightly bigger */
        height: 16px;
    }

    .search-query-details {
        display: none;
    }

    .search-query-details.hidden {
        display: none;
    }

    .chevron-icon {
        display: none;
    }

    .animate-spin-slow {
        animation: spin var(--animation-duration-shine) var(--ease-linear) infinite;
    }

    @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
    }

    .citations-container {
        margin-top: 16px;
        padding-top: 12px;
        border-top: 1px solid var(--border);
        animation: fadeIn var(--transition-duration-reveal) var(--ease-css-out);
        width: 100%;
    }

    .citations-title {
        font-size: var(--text-caption);
        font-weight: 600;
        color: var(--foreground);
        margin-bottom: 8px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }

    .citations-scroll {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 8px;
        scrollbar-width: none;
        -ms-overflow-style: none;
    }

    .citations-scroll::-webkit-scrollbar {
        display: none;
    }

    .citation-card {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        gap: 8px;
        background: var(--white-a5);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        padding: 6px 10px;
        cursor: pointer;
        transition: all var(--transition-duration-base) var(--ease-css);
        max-width: 200px;
    }

    .citation-card:hover {
        background: var(--border);
        border-color: var(--white-a20);
    }

    .citation-favicon {
        width: 16px;
        height: 16px;
        border-radius: var(--radius-sm);
        flex-shrink: 0;
    }

    .citation-info {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }

    .citation-card-title {
        font-size: var(--text-caption);
        font-weight: 500;
        color: var(--white-a90);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .citation-domain {
        font-size: var(--text-tiny);
        color: var(--zinc-400);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
`;
