import { css } from '../assets/lit-core-2.7.4.min.js';

export const screenshotViewStyles = css`
    * {
        font-family: var(--font-system);
        cursor: default;
        user-select: none;
    }

    :host {
        display: block;
        width: 100%;
        height: 100%;
        color: var(--foreground);
    }

    .screenshot-container {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        background: var(--background);
        border-radius: var(--radius-lg);
        border: 1px solid var(--white-a40);
        backdrop-filter: blur(25px);
        box-sizing: border-box;
        position: relative;
        padding: 12px;
        overflow: auto;
    }

    .screenshot-container::before {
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

    .screenshot-image {
        max-width: 100%;
        max-height: 100%;
        border-radius: var(--radius-md);
        box-shadow: var(--shadow-screenshot);
        object-fit: contain;
    }

    .loading-state {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: var(--white-a70);
        font-size: var(--text-caption);
    }

    .screenshot-container::-webkit-scrollbar {
        width: 6px;
    }

    .screenshot-container::-webkit-scrollbar-track {
        background: var(--white-a5);
        border-radius: var(--radius-xs);
    }

    .screenshot-container::-webkit-scrollbar-thumb {
        background: var(--white-a20);
        border-radius: var(--radius-xs);
    }

    .screenshot-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a30);
    }

    /* Glass bypass */
    :host-context(body.has-glass) .screenshot-container,
    :host-context(body.has-glass) .screenshot-container::before {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        filter: none !important;
        backdrop-filter: none !important;
    }
`;
