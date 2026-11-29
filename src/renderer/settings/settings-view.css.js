import { css } from '../assets/lit-core-2.7.4.min.js';

export const settingsViewStyles = css`
    * {
        font-family: var(--font-sans);
        cursor: default;
        user-select: none;
    }

    :host {
        display: block;
        width: 240px;
        height: 100%;
        color: var(--foreground);
    }

    /* ────────────────[ TOGGLE SWITCH STYLING ]─────────────── */
    .toggle-container {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 0;
        transition: all var(--transition-duration-fast) var(--ease-css);
    }

    .toggle-label {
        font-size: var(--text-caption);
        font-weight: 500;
        color: var(--foreground);
        flex: 1;
    }

    /* Stealth mode specific styling */
    .stealth-toggle.off {
        opacity: 0.5;
    }

    .stealth-toggle.on {
        opacity: 1;
    }

    /* Auto update toggle opacity */
    .auto-update-toggle.off {
        opacity: 0.5;
    }

    .auto-update-toggle.on {
        opacity: 1;
    }

    .toggle-switch {
        position: relative;
        width: 32px;
        height: 16px;
        background: var(--white-a20);
        border-radius: var(--radius-full);
        cursor: pointer;
        transition: all var(--transition-duration-base) var(--ease-css);
        flex-shrink: 0;
    }

    .toggle-switch.active {
        background: var(--blue-500);
    }

    .toggle-knob {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 12px;
        height: 12px;
        background: var(--foreground);
        border-radius: var(--radius-circle);
        box-shadow: var(--shadow-control);
        transition: transform var(--transition-duration-base) var(--ease-css);
    }

    .toggle-switch.active .toggle-knob {
        transform: translateX(16px);
    }

    /* ────────────────[ KEYBOARD SHORTCUT STYLING ]─────────────── */
    .shortcut-key {
        background: var(--white-a5);
        color: var(--foreground);
        border-radius: var(--radius-sm);
        padding: 2px 8px;
        font-size: var(--text-caption);
        line-height: 1;
        transition: all var(--transition-duration-fast) var(--ease-css);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 16px;
        height: 16px;
    }

    .shortcut-key:hover {
        background: var(--border);
    }

    .shortcut-keys {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    /* ────────────────[ GLASSMORPHISM ENHANCEMENTS ]─────────────── */
    .settings-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        width: 100%;
        background: var(--black-a80);
        backdrop-filter: blur(12px);
        border-radius: var(--radius-lg);
        border: 1px solid var(--white-a40);
        box-sizing: border-box;
        position: relative;
        overflow-y: auto;
        padding: 12px 12px;
        z-index: 1000;
    }

    .settings-container::-webkit-scrollbar {
        width: 6px;
    }

    .settings-container::-webkit-scrollbar-track {
        background: var(--white-a5);
        border-radius: var(--radius-xs);
    }

    .settings-container::-webkit-scrollbar-thumb {
        background: var(--white-a20);
        border-radius: var(--radius-xs);
    }

    .settings-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a30);
    }

    .settings-container::before {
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

    .header-section {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        padding-bottom: 6px;
        border-bottom: 1px solid var(--border);
        position: relative;
        z-index: 1;
    }

    .app-title {
        font-size: var(--text-caption);
        font-weight: 500;
        color: var(--foreground);
        margin: 0 0 4px 0;
    }

    .account-info {
        font-size: var(--text-caption);
        color: var(--white-a70);
        margin: 0;
    }

    .version-info {
        font-size: var(--text-caption);
        color: var(--white-a70);
        margin: 0;
        text-align: center;
        margin-top: 16px;
    }

    .invisibility-icon {
        padding-top: 2px;
        opacity: 0;
        transition: opacity var(--transition-duration-slow) var(--ease-css);
    }

    .invisibility-icon.visible {
        opacity: 1;
    }

    .invisibility-icon svg {
        width: 16px;
        height: 16px;
    }

    .shortcuts-section {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 4px 0;
        position: relative;
        z-index: 1;
    }

    .shortcut-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 0;
        color: var(--foreground);
        font-size: var(--text-caption);
    }

    .shortcut-name {
        font-weight: 300;
    }

    .shortcut-keys {
        display: flex;
        align-items: center;
        gap: 3px;
    }

    .cmd-key,
    .shortcut-key {
        background: var(--white-a5);
        border-radius: var(--radius-sm);
        width: auto;
        min-width: 16px;
        height: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: var(--text-label);
        font-weight: 500;
        color: var(--foreground);
        padding: 2px 8px;
        line-height: 1;
        transition: all var(--transition-duration-fast) var(--ease-css);
    }

    .cmd-key:hover,
    .shortcut-key:hover {
        background: var(--border);
    }

    /* Buttons Section */
    .buttons-section {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding-top: 6px;
        border-top: 1px solid var(--border);
        position: relative;
        z-index: 1;
        flex: 1;
    }

    .settings-button {
        background: var(--white-a5);
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        color: var(--foreground);
        padding: 5px 10px;
        font-size: var(--text-caption);
        font-weight: 400;
        cursor: pointer;
        transition: all var(--transition-duration-fast) var(--ease-css);
        display: flex;
        align-items: center;
        justify-content: center;
        white-space: nowrap;
    }

    .settings-button:hover {
        background: var(--border);
        border-color: var(--white-a20);
    }

    .settings-button:active {
        transform: translateY(1px);
    }

    .settings-button.full-width {
        width: 100%;
    }

    .settings-button.half-width {
        flex: 1;
    }

    .settings-button.danger {
        background: var(--red-500-a10);
        border-color: var(--system-red-a30);
        color: var(--system-red-a90);
    }

    .settings-button.danger:hover {
        background: var(--system-red-a15);
        border-color: var(--system-red-a40);
    }

    .settings-button.primary {
        background-color: var(--blue-500-a50);
        border-color: var(--blue-500-a60);
        color: var(--foreground);
        font-weight: 600;
    }

    .settings-button.primary:hover {
        background-color: var(--blue-500-a65);
        border-color: var(--blue-500-a75);
    }

    .move-buttons,
    .bottom-buttons {
        display: flex;
        gap: 4px;
    }

    /* Preset Management Section */
    .preset-section {
        padding: 6px 0;
        border-top: 1px solid var(--border);
    }

    .preset-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 4px;
    }

    .preset-title {
        font-size: var(--text-caption);
        font-weight: 500;
        color: var(--foreground);
    }

    .preset-count {
        font-size: var(--text-micro);
        color: var(--white-a50);
        margin-left: 4px;
    }

    .preset-toggle {
        font-size: var(--text-tiny);
        color: var(--muted-foreground);
        cursor: pointer;
        padding: 2px 4px;
        border-radius: var(--radius-2xs);
        transition: background-color var(--transition-duration-fast) var(--ease-css);
    }

    .preset-toggle:hover {
        background: var(--border);
    }

    .preset-list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 120px;
        overflow-y: auto;
    }

    .monitor-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 6px;
        background: var(--white-a5);
        border-radius: var(--radius-xs);
        cursor: pointer;
        transition: all var(--transition-duration-fast) var(--ease-css);
        font-size: var(--text-label);
        border: 1px solid transparent;
    }

    .monitor-item:hover {
        background: var(--border);
        border-color: var(--border);
    }

    .monitor-item.selected {
        background: var(--system-blue-a25);
        border-color: var(--system-blue-a60);
        box-shadow: var(--shadow-focus);
    }

    .preset-item-plain {
        background: transparent !important;
        border: none !important;
        border-radius: 0 !important;
        cursor: default !important;
        transition: none !important;
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 0;
        color: var(--foreground);
        font-size: var(--text-caption);
    }

    .preset-item-plain:hover {
        background: transparent !important;
        border-color: transparent !important;
    }

    .preset-item-plain .preset-name {
        font-weight: 300;
        flex: 1;
    }

    .monitor-name {
        color: var(--foreground);
        flex: 1;
        text-overflow: ellipsis;
        overflow: hidden;
        white-space: nowrap;
        font-weight: 300;
    }

    .monitor-item.selected .monitor-name {
        font-weight: 500;
    }

    .monitor-status {
        font-size: var(--text-micro);
        color: var(--system-blue-a80);
        font-weight: 500;
        margin-left: 6px;
    }

    .no-presets-message {
        padding: 12px 8px;
        text-align: center;
        color: var(--white-a50);
        font-size: var(--text-tiny);
        line-height: 1.4;
    }

    .no-presets-message .web-link {
        color: var(--system-blue-a80);
        text-decoration: underline;
        cursor: pointer;
    }

    .no-presets-message .web-link:hover {
        color: var(--system-blue);
    }

    .loading-state {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: var(--white-a70);
        font-size: var(--text-caption);
    }

    .loading-spinner {
        width: 12px;
        height: 12px;
        border: 1px solid var(--white-a20);
        border-top: 1px solid var(--white-a80);
        border-radius: var(--radius-circle);
        animation: spin var(--animation-duration-spin) var(--ease-linear) infinite;
        margin-right: 6px;
    }

    @keyframes spin {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }

    .hidden {
        display: none;
    }

    /* ────────────────[ THINKING DOTS ANIMATION ]─────────────── */
    .thinking-dots {
        display: flex;
        align-items: center;
        gap: 2px;
        margin-left: 8px;
    }

    .thinking-dot {
        width: 4px;
        height: 4px;
        background: var(--muted-foreground);
        border-radius: var(--radius-circle);
        animation: thinking-pulse var(--animation-duration-bounce) infinite var(--ease-css-in-out);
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

    @keyframes thinking-pulse {
        0%,
        80%,
        100% {
            transform: scale(0.8);
            opacity: 0.5;
        }
        40% {
            transform: scale(1);
            opacity: 1;
        }
    }

    .thinking-slide {
        animation: slideInFromRight var(--transition-duration-slow) var(--ease-css-out);
    }

    @keyframes slideInFromRight {
        0% {
            transform: translateX(10px);
            opacity: 0;
        }
        100% {
            transform: translateX(0);
            opacity: 1;
        }
    }

    /* Logout button loading state */
    .logout-loading {
        opacity: 0.7;
        pointer-events: none;
    }

    .logout-loading:hover {
        background: var(--white-a5);
        border-color: var(--border);
    }

    /* ────────────────[ GLASS BYPASS ]─────────────── */
    :host-context(body.has-glass) {
        animation: none !important;
        transition: none !important;
        transform: none !important;
        will-change: auto !important;
    }

    :host-context(body.has-glass) * {
        background: transparent !important;
        filter: none !important;
        backdrop-filter: none !important;
        box-shadow: none !important;
        outline: none !important;
        border: none !important;
        border-radius: 0 !important;
        transition: none !important;
        animation: none !important;
    }

    :host-context(body.has-glass) .settings-container::before {
        display: none !important;
    }
`;
