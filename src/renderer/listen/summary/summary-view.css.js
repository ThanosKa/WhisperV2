import { css } from '../../assets/lit-core-2.7.4.min.js';

export const summaryViewStyles = css`
    :host {
        display: block;
        width: 100%;
    }

    /* Inherit font styles from parent */

    /* highlight.js 스타일 추가 */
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
    .hljs-variable {
        color: var(--syntax-cyan) !important;
    }
    .hljs-built_in {
        color: var(--syntax-orange) !important;
    }
    .hljs-title {
        color: var(--syntax-green) !important;
    }
    .hljs-attr {
        color: var(--syntax-green) !important;
    }
    .hljs-tag {
        color: var(--syntax-pink) !important;
    }

    .insights-container {
        overflow-y: auto;
        padding: 12px 16px 16px 16px;
        position: relative;
        z-index: 1;
        /* Dynamic sizing: grows with content, scrolls when exceeds window */
        min-height: 200px; /* Minimum for empty state */
        max-height: 450px; /* Leave room for top bar */
        height: auto;
        flex: 1;
        box-sizing: border-box;
    }

    /* Visibility handled by parent component */

    .insights-container::-webkit-scrollbar {
        width: 8px;
    }
    .insights-container::-webkit-scrollbar-track {
        background: var(--black-a10);
        border-radius: var(--radius-sm);
    }
    .insights-container::-webkit-scrollbar-thumb {
        background: var(--white-a30);
        border-radius: var(--radius-sm);
    }
    .insights-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a50);
    }

    insights-title {
        color: var(--foreground);
        font-size: var(--text-subheading);
        font-weight: 500;
        font-family: var(--font-helvetica);
        margin: 12px 0 8px 0;
        display: block;
    }

    .insights-container h4 {
        color: var(--foreground);
        font-size: var(--text-caption);
        font-weight: 600;
        margin: 12px 0 8px 0;
        padding: 4px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        cursor: default;
    }

    .insights-container h4:hover {
        background: transparent;
    }

    .insights-container h4:first-child {
        margin-top: 0;
    }

    .outline-item {
        color: var(--foreground);
        font-size: var(--text-label);
        line-height: 1.4;
        margin: 4px 0;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
        cursor: pointer;
        word-wrap: break-word;
    }

    .outline-item:hover {
        background: var(--border);
    }

    .request-item {
        color: var(--foreground);
        font-size: var(--text-caption);
        line-height: 1.2;
        margin: 4px 0;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        cursor: default;
        word-wrap: break-word;
        transition: background-color var(--transition-duration-fast) var(--ease-css);
    }

    .request-item.clickable {
        cursor: pointer;
        transition: all var(--transition-duration-fast) var(--ease-css);
    }
    .request-item.clickable:hover {
        background: var(--border);
        transform: translateX(2px);
    }

    /* 마크다운 렌더링된 콘텐츠 스타일 */
    .markdown-content {
        color: var(--foreground);
        font-size: var(--text-reading);
        line-height: 1.4;
        margin: 4px 0;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        cursor: pointer;
        word-wrap: break-word;
        transition: all var(--transition-duration-fast) var(--ease-css);
    }

    .markdown-content:hover {
        background: var(--border);
        transform: translateX(2px);
    }

    .markdown-content p {
        margin: 4px 0;
    }

    .markdown-content ul,
    .markdown-content ol {
        margin: 4px 0;
        padding-left: 16px;
    }

    .markdown-content li {
        margin: 2px 0;
    }

    .markdown-content a {
        color: var(--syntax-cyan);
        text-decoration: none;
    }

    .markdown-content a:hover {
        text-decoration: underline;
    }

    .markdown-content strong {
        font-weight: 600;
        color: var(--syntax-foreground);
    }

    .markdown-content em {
        font-style: italic;
        color: var(--syntax-yellow);
    }

    .empty-state {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100px;
        color: var(--muted-foreground);
        font-size: var(--text-caption);
    }

    /* Meeting Recap - scrollable summary */
    .meeting-intro-container {
        max-height: 100px;
        overflow-y: auto;
        margin-bottom: 16px;
        padding-right: 4px;
    }

    .meeting-intro-container::-webkit-scrollbar {
        width: 6px;
    }
    .meeting-intro-container::-webkit-scrollbar-track {
        background: var(--black-a10);
        border-radius: var(--radius-xs);
    }
    .meeting-intro-container::-webkit-scrollbar-thumb {
        background: var(--white-a20);
        border-radius: var(--radius-xs);
    }
    .meeting-intro-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a40);
    }

    .meeting-intro-item {
        color: var(--foreground);
        font-size: var(--text-reading);
        line-height: 1.4;
        margin: 4px 0;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        word-wrap: break-word;
    }

    /* Scrollable Questions and Defines only */
    .scrollable-actions-container {
        max-height: 120px;
        overflow-y: auto;
        margin-bottom: 16px;
        padding-right: 4px;
    }

    .scrollable-actions-container::-webkit-scrollbar {
        width: 6px;
    }
    .scrollable-actions-container::-webkit-scrollbar-track {
        background: var(--black-a10);
        border-radius: var(--radius-xs);
    }
    .scrollable-actions-container::-webkit-scrollbar-thumb {
        background: var(--white-a20);
        border-radius: var(--radius-xs);
    }
    .scrollable-actions-container::-webkit-scrollbar-thumb:hover {
        background: var(--white-a40);
    }

    .scrollable-action-item {
        color: var(--foreground);
        font-size: var(--text-reading);
        line-height: 1.4;
        margin: 2px 4px;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        cursor: pointer;
        word-wrap: break-word;
        transition: all var(--transition-duration-fast) var(--ease-css);
        border-left: 2px solid var(--white-a20);
        opacity: 0;
        animation: fadeIn var(--transition-duration-reveal) var(--ease-css-in-out) forwards;
    }

    .scrollable-action-item:hover {
        background: var(--border);
        transform: translateX(2px);
        border-left-color: var(--white-a50);
    }

    .search-action-item {
        border-left: 2px solid var(--white-a20) !important;
        background: transparent;
    }

    .search-action-item:hover {
        background: var(--border);
        border-left-color: var(--white-a50) !important;
    }

    /* Fixed Action Buttons (same style as others + 2px more) */
    .fixed-action-item {
        color: var(--foreground);
        font-size: var(--text-reading);
        line-height: 1.4;
        margin: 4px 0;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        cursor: pointer;
        word-wrap: break-word;
        transition: all var(--transition-duration-fast) var(--ease-css);
    }

    .fixed-action-item:hover {
        background: var(--border);
        transform: translateX(2px);
    }

    /* Follow-ups (no border, as before) */
    .followup-item {
        color: var(--foreground);
        font-size: var(--text-reading);
        line-height: 1.4;
        margin: 4px 0;
        padding: 6px 8px;
        border-radius: var(--radius-sm);
        background: transparent;
        cursor: pointer;
        word-wrap: break-word;
        transition: all var(--transition-duration-fast) var(--ease-css);
    }

    .followup-item:hover {
        background: var(--border);
        transform: translateX(2px);
    }

    /* Improved Table Styles for Insights */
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

    .insights-container table {
        width: 100%;
        border-collapse: collapse;
        margin: 0;
        font-size: var(--text-small);
        color: var(--white-a90);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        overflow: hidden;
    }

    .insights-container th {
        background: var(--border);
        padding: 10px;
        text-align: left;
        font-weight: 600;
        border-bottom: 1px solid var(--white-a15);
    }

    .insights-container td {
        padding: 8px 10px;
        border-bottom: 1px solid var(--white-a5);
        vertical-align: top;
    }

    .insights-container tr:last-child td {
        border-bottom: none;
    }

    /* Click to ask Whisper prompt */
    .whisper-prompt {
        color: var(--muted-foreground);
        font-size: var(--text-small);
        font-weight: 400;
        text-align: center;
        margin: 16px 0 8px 0;
        padding: 4px 8px;
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
`;
