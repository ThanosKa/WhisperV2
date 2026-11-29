import { LitElement } from "@/renderer/assets/lit-core-2.7.4.min.js";
import {
  parser,
  parser_write,
  parser_end,
  default_renderer,
} from "@/renderer/assets/smd.js";
import { styles } from "./ask-view.css.js";
import { renderTemplate } from "./ask-view.template.js";

const BASE_DELAY = 1;
const MIN_DELAY = 0;

function calcDelay(wordIndex) {
  return Math.max(MIN_DELAY, BASE_DELAY * Math.exp(-wordIndex / 30));
}

export class AskView extends LitElement {
  static properties = {
    currentResponse: { type: String },
    currentQuestion: { type: String },
    isLoading: { type: Boolean },
    copyState: { type: String },
    isHovering: { type: Boolean },
    hoveredLineIndex: { type: Number },
    lineCopyState: { type: Object },
    showTextInput: { type: Boolean },
    headerText: { type: String },
    headerAnimating: { type: Boolean },
    isStreaming: { type: Boolean },
    windowHeight: { type: Number },
    interrupted: { type: Boolean },
    isAnalyzing: { type: Boolean },
    useScreenCapture: { type: Boolean },
    isSearching: { type: Boolean },
    searchCompleted: { type: Boolean },
    searchQuery: { type: String },
    citations: { type: Array },
    webSearchEnabled: { type: Boolean },
    chatHistory: { type: Array },
  };

  static styles = styles;

  constructor() {
    super();
    this.currentResponse = "";
    this.currentQuestion = "";
    this.isLoading = false;
    this.copyState = "idle";
    this.showTextInput = true;
    this.headerText = "AI Response";
    this.headerAnimating = false;
    this.isStreaming = false;
    this.windowHeight = window.innerHeight;
    this.interrupted = false;
    this.isAnalyzing = false;
    this.useScreenCapture = true;
    this.isSearching = false;
    this.searchCompleted = false;
    this.searchQuery = "";
    this.searchQueries = [];
    this.citations = [];
    this.webSearchEnabled = false;
    this.chatHistory = [];
    this.searchQueries = [];

    this.isAnimating = false;

    this.displayBuffer = "";
    this.typewriterInterval = null;
    this.pendingText = "";

    this._appendedCurrentQuestion = false;

    this.marked = null;
    this.hljs = null;
    this.DOMPurify = null;
    this.isLibrariesLoaded = false;

    this.smdParser = null;
    this.smdContainer = null;
    this.lastProcessedLength = 0;
    this.wordCount = 0;

    this.handleSendText = this.handleSendText.bind(this);
    this.handleTextKeydown = this.handleTextKeydown.bind(this);
    this.handleCopy = this.handleCopy.bind(this);
    this.clearResponseContent = this.clearResponseContent.bind(this);
    this.handleCloseAskWindow = this.handleCloseAskWindow.bind(this);
    this.handleCloseIfNoContent = this.handleCloseIfNoContent.bind(this);
    this.handleToggleScreenCapture = this.handleToggleScreenCapture.bind(this);
    this.handleToggleWebSearch = this.handleToggleWebSearch.bind(this);

    this.analyzeTimeout = null;

    void this.loadLibraries();

    this.isThrottled = false;

    this._linkHandlerAttached = false;

    this._autoScroll = true;
    this._scrollHandlerAttached = false;
    this._onResponseScroll = null;

    this._screenshotHideTimer = null;

    this._lastScreenshotData = null;
  }

  connectedCallback() {
    super.connectedCallback();

    console.log(
      "📱 AskView connectedCallback - Setting up IPC event listeners",
    );

    document.addEventListener("keydown", this.handleEscKey);

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const contentHeight = entry.contentRect.height;
        const borderPadding = 10;
        const targetHeight = Math.min(
          650,
          Math.max(50, contentHeight + borderPadding),
        );

        if (targetHeight > window.innerHeight - 4) {
          this.requestWindowResize(targetHeight);
        }
      }
    });

    const container = this.shadowRoot?.querySelector(".ask-container");
    if (container) this.resizeObserver.observe(container);

    this.updateComplete.then(() => {
      this.attachResponseScrollHandler();
      this.attachLinkInterceptor();
    });

    this.handleQuestionFromAssistant = (event, question) => {
      console.log("AskView: Received question from ListenView:", question);
      void this.handleSendText(null, question);
    };

    if (window.api) {
      window.api.askView.setUseScreenCapture(this.useScreenCapture);

      this._onShowTextInputFn = () => {
        console.log("Show text input signal received");
        if (!this.showTextInput) {
          this.showTextInput = true;
          this.updateComplete.then(() => this.focusTextInput());
        } else {
          this.focusTextInput();
        }
      };
      window.api.askView.onShowTextInput(this._onShowTextInputFn);

      this._onAskStateUpdateFn = (event, newState) => {
        const wasLoading = this.isLoading;
        this.currentResponse = newState.currentResponse;
        this.currentQuestion = newState.currentQuestion;
        this.isLoading = newState.isLoading;
        this.isStreaming = newState.isStreaming;
        this.interrupted = newState.interrupted;
        this.isSearching = newState.isSearching;
        this.searchCompleted = newState.searchCompleted;
        this.searchQuery = newState.searchQuery;

        if (
          this.isSearching &&
          typeof this.searchQuery === "string" &&
          this.searchQuery
        ) {
          if (!this.searchQueries.includes(this.searchQuery)) {
            this.searchQueries.push(this.searchQuery);
          }
        }

        this.citations = newState.citations || [];

        if (newState.isLoading && !wasLoading) {
          this.startAnalyzeState();
        }

        const wasHidden = !this.showTextInput;
        this.showTextInput = newState.showTextInput;

        if (newState.showTextInput) {
          if (wasHidden) {
            this.updateComplete.then(() => this.focusTextInput());
          } else {
            this.focusTextInput();
          }
        }

        if (newState.isLoading && !wasLoading && newState.currentQuestion) {
          if (this._appendedCurrentQuestion) {
            this._appendedCurrentQuestion = false;
            if (newState.screenshotData && newState.screenshotData.base64) {
              this.addScreenshotIndicatorToLastUserMessage(
                newState.screenshotData,
              );
              this._lastScreenshotData = newState.screenshotData;
            }
          } else {
            this.appendUserMessage(
              newState.currentQuestion,
              newState.screenshotData,
            );
            if (newState.screenshotData) {
              this._lastScreenshotData = newState.screenshotData;
            }
          }
        }

        if (
          newState.screenshotData &&
          newState.screenshotData.base64 &&
          (!this._lastScreenshotData ||
            this._lastScreenshotData.timestamp !==
              newState.screenshotData.timestamp)
        ) {
          const responseContainer = this.responseContainer;
          if (responseContainer) {
            const userMessages =
              responseContainer.querySelectorAll(".msg-user");
            const lastUserMessage = userMessages[userMessages.length - 1];
            if (
              lastUserMessage &&
              !lastUserMessage.querySelector(".screenshot-indicator")
            ) {
              this.addScreenshotIndicatorToLastUserMessage(
                newState.screenshotData,
              );
            }
          }
          this._lastScreenshotData = newState.screenshotData;
        }
      };
      window.api.askView.onAskStateUpdate(this._onAskStateUpdateFn);
      this.handleAskStreamError = (event, payload) => {
        console.warn("AskView: Stream error received", payload?.error);
        this.isLoading = false;
        this.isStreaming = true;
        this.interrupted = false;
        this.showTextInput = false;

        const isQuota =
          payload &&
          (payload.error === "quota_exceeded" ||
            /429|too many requests/i.test(String(payload.error || "")));
        if (isQuota) {
          const baseUrl = (
            window.api?.env?.API_BASE_URL || "https://www.app-whisper.com"
          ).replace(/\/$/, "");
          const pricingUrl = `${baseUrl}/pricing`;
          this.currentResponse = `**Daily limit reached**\n\nYou've used all your free responses for today.\n\n[Upgrade to Pro](${pricingUrl}) for unlimited responses.`;
        } else {
          this.currentResponse = "Something went wrong.";
        }
        this.renderContent();
        this.adjustWindowHeightThrottled();
      };
      window.api.askView.onAskStreamError(this.handleAskStreamError);
      console.log("AskView: IPC event listeners registered successfully");
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.typewriterInterval) {
      clearInterval(this.typewriterInterval);
      this.typewriterInterval = null;
    }
    this.resizeObserver?.disconnect();

    console.log(
      "📱 AskView disconnectedCallback - Removing IPC event listeners",
    );

    document.removeEventListener("keydown", this.handleEscKey);

    if (this.copyTimeout) {
      clearTimeout(this.copyTimeout);
    }

    if (this.headerAnimationTimeout) {
      clearTimeout(this.headerAnimationTimeout);
    }

    if (this.streamingTimeout) {
      clearTimeout(this.streamingTimeout);
    }

    if (this.analyzeTimeout) {
      clearTimeout(this.analyzeTimeout);
    }

    Object.values(this.lineCopyTimeouts || {}).forEach((timeout) =>
      clearTimeout(timeout),
    );

    if (window.api) {
      if (this._onAskStateUpdateFn) {
        window.api.askView.removeOnAskStateUpdate(this._onAskStateUpdateFn);
        this._onAskStateUpdateFn = null;
      }
      if (this._onShowTextInputFn) {
        window.api.askView.removeOnShowTextInput(this._onShowTextInputFn);
        this._onShowTextInputFn = null;
      }
      if (this.handleAskStreamError) {
        window.api.askView.removeOnAskStreamError(this.handleAskStreamError);
      }
      console.log("✅ AskView: IPC event listeners removed");
    }

    const resp = this.responseContainer;
    if (resp && this._onResponseScroll) {
      resp.removeEventListener("scroll", this._onResponseScroll);
    }
    this._scrollHandlerAttached = false;
    this._onResponseScroll = null;
  }

  async loadLibraries() {
    try {
      if (!window.marked) {
        await this.loadScript("../../assets/marked-4.3.0.min.js");
      }

      if (!window.hljs) {
        await this.loadScript("../../assets/highlight-11.9.0.min.js");
      }

      if (!window.DOMPurify) {
        await this.loadScript("../../assets/dompurify-3.0.7.min.js");
      }

      this.marked = window.marked;
      this.hljs = window.hljs;
      this.DOMPurify = window.DOMPurify;

      if (this.marked && this.hljs) {
        this.marked.setOptions({
          highlight: (code, lang) => {
            if (lang && this.hljs.getLanguage(lang)) {
              try {
                return this.hljs.highlight(code, { language: lang }).value;
              } catch (err) {
                console.warn("Highlight error:", err);
              }
            }
            try {
              return this.hljs.highlightAuto(code).value;
            } catch (err) {
              console.warn("Auto highlight error:", err);
            }
            return code;
          },
          breaks: true,
          gfm: true,
          pedantic: false,
          smartypants: false,
          xhtml: false,
        });

        this.isLibrariesLoaded = true;
        this.renderContent();
        console.log("Markdown libraries loaded successfully in AskView");
      }

      if (this.DOMPurify) {
        this.isDOMPurifyLoaded = true;
        console.log("DOMPurify loaded successfully in AskView");
      }
    } catch (error) {
      console.error("Failed to load libraries in AskView:", error);
    }
  }

  handleCloseAskWindow() {
    this.clearResponseContent();
    this.clearConversationHistory();
    window.api.askView.closeAskWindow();
  }

  handleCloseIfNoContent() {
    if (!this.currentResponse && !this.isLoading && !this.isStreaming) {
      this.handleCloseAskWindow();
    }
  }

  handleEscKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (this.isStreaming || this.isAnimating) {
        void this.handleInterrupt();
      } else {
        this.handleCloseIfNoContent();
      }
    }
  };

  clearResponseContent() {
    this.currentResponse = "";
    this.currentQuestion = "";
    this.isLoading = false;
    this.isStreaming = false;
    this.isAnalyzing = false;
    this.headerText = "AI Response";
    this.showTextInput = true;
    this.lastProcessedLength = 0;
    this.smdParser = null;
    this.smdContainer = null;
    this.wordCount = 0;
    this.interrupted = false;
    this.isSearching = false;
    this.searchCompleted = false;
    this.searchQuery = "";
    this.searchQueries = [];
    this.citations = [];
    this._appendedCurrentQuestion = false;
    this._lastScreenshotData = null;

    if (this.analyzeTimeout) {
      clearTimeout(this.analyzeTimeout);
      this.analyzeTimeout = null;
    }
  }

  clearConversationHistory() {
    const responseContainer = this.responseContainer;
    if (responseContainer) {
      responseContainer.innerHTML = "";
    }
    console.log("Conversation history cleared");
  }

  startAnalyzeState() {
    this.isAnalyzing = true;

    if (this.analyzeTimeout) {
      clearTimeout(this.analyzeTimeout);
    }

    this.analyzeTimeout = setTimeout(() => {
      this.isAnalyzing = false;
      this.requestUpdate();
    }, 800);

    this.requestUpdate();
  }

  handleInputFocus() {
    this.isInputFocused = true;
  }

  focusTextInput() {
    requestAnimationFrame(() => {
      const textInput = this.shadowRoot?.getElementById("textInput");
      if (textInput) {
        textInput.focus();
      }
    });
  }

  loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  parseMarkdown(text) {
    if (!text) return "";

    if (!this.isLibrariesLoaded || !this.marked) {
      return text;
    }

    try {
      return this.marked(text);
    } catch (error) {
      console.error("Markdown parsing error in AskView:", error);
      return text;
    }
  }

  fixIncompleteCodeBlocks(text) {
    if (!text) return text;

    const codeBlockMarkers = text.match(/```/g) || [];
    const markerCount = codeBlockMarkers.length;

    if (markerCount % 2 === 1) {
      return text + "\n```";
    }

    return text;
  }

  renderContent() {
    const responseContainer = this.responseContainer;
    if (!responseContainer) return;

    this.attachResponseScrollHandler();

    if (this.currentResponse) {
      const containerMissing =
        !this.smdContainer || !this.smdContainer.isConnected;
      if (this.isStreaming || containerMissing) {
        this.renderStreamingMarkdown(responseContainer);
      }
    }

    if (
      !this.isStreaming &&
      !this.isAnimating &&
      this.citations &&
      this.citations.length > 0
    ) {
      this.enhanceCitations(responseContainer);
    }

    if (this.isSearching) {
      this.ensureSearchStatusContainer(responseContainer);
      this._autoScroll = true;
    } else {
      const searchMsg = responseContainer.querySelector(".search-status-msg");
      if (searchMsg) searchMsg.remove();
    }

    if (this.isLoading && !this.currentResponse && !this.isSearching) {
      this.ensureLoadingContainer(responseContainer);
      this._autoScroll = true;
    } else {
      const loadingContainer =
        responseContainer.querySelector("#loadingContainer");
      if (loadingContainer) {
        loadingContainer.closest(".msg-assistant").remove();
      }
    }

    if (this.isStreaming && !this.currentResponse && !this.isSearching) {
      this.ensureStreamingLoadingContainer(responseContainer);
      this._autoScroll = true;
    } else {
      const streamingLoadingContainer = responseContainer.querySelector(
        "#streamingLoadingContainer",
      );
      if (streamingLoadingContainer) {
        streamingLoadingContainer.closest(".msg-assistant").remove();
      }
    }

    if (
      this.citations &&
      this.citations.length > 0 &&
      !this.isStreaming &&
      !this.isSearching
    ) {
      this.ensureCitationsContainer(responseContainer);
    }

    this.adjustWindowHeightThrottled();
  }

  enhanceCitations(responseContainer, force = false) {
    if (!this.citations || this.citations.length === 0) return;

    const selector = force
      ? ".msg-assistant:not(.search-status-msg) .msg-content:not(.search-status-simple)"
      : ".msg-assistant:not(.search-status-msg):last-of-type .msg-content:not(.search-status-simple)";

    const targets = responseContainer.querySelectorAll(selector);

    targets.forEach((target) => {
      if (!force && target.id === "assistantStream") return;

      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          const parent = node.parentElement;
          const isForbidden = parent.closest("a, pre, code");
          return isForbidden ? NodeFilter.FILTER_REJECT : NodeFilter.SHOW_TEXT;
        },
      });

      const nodesToProcess = [];
      let currentNode;
      while ((currentNode = walker.nextNode())) {
        nodesToProcess.push(currentNode);
      }

      nodesToProcess.forEach((textNode) => {
        const content = textNode.nodeValue;
        const citationRegex = /\\?\[(\d+)\]/g;
        let match;
        const matches = [];

        while ((match = citationRegex.exec(content)) !== null) {
          matches.push(match);
        }

        for (let i = matches.length - 1; i >= 0; i--) {
          const m = matches[i];
          const citationIdx = parseInt(m[1]) - 1;
          const cite = this.citations[citationIdx];

          if (cite) {
            const markerText = m[0];

            const remainingTextNode = textNode.splitText(m.index);
            remainingTextNode.nodeValue = remainingTextNode.nodeValue.substring(
              markerText.length,
            );

            const link = document.createElement("a");
            link.href = cite.url;
            link.target = "_blank";
            link.title = cite.title;
            link.className = "citation-link";
            link.textContent = markerText;
            link.dataset.citationIndex = citationIdx + 1;

            textNode.parentNode.insertBefore(link, remainingTextNode);

            this.attachLinkInterceptor();
          }
        }
      });
    });
  }

  ensureSearchStatusContainer(responseContainer) {
    let existing = responseContainer.querySelector(".search-status-msg");

    if (existing) {
      const querySpan = existing.querySelector(".search-query-text");
      const statusLabel = existing.querySelector(".search-status-text-base");

      if (this.searchQueries && this.searchQueries.length > 0 && querySpan) {
        const sanitizedQueries = this.searchQueries
          .map((q) => (typeof q === "string" ? q : ""))
          .filter((q) => q.length > 0);
        const fullQueryText = sanitizedQueries.join(", ");
        querySpan.textContent = ` ${fullQueryText}`;

        if (statusLabel) {
          statusLabel.textContent =
            this.searchQueries.length > 1
              ? "Searching the web for multiple queries"
              : "Searching the web for";
          statusLabel.classList.remove("shiny-text");
        }
        querySpan.classList.add("shiny-text");
      } else if (
        (typeof this.searchQuery !== "string" || !this.searchQuery) &&
        querySpan
      ) {
        querySpan.textContent = "";
        querySpan.classList.remove("shiny-text");
        if (statusLabel) {
          statusLabel.textContent = "Searching the web...";
          statusLabel.classList.add("shiny-text");
        }
      }

      if (responseContainer.lastElementChild !== existing) {
        responseContainer.appendChild(existing);
      }

      return existing.querySelector(".search-status-simple");
    }

    const msg = document.createElement("div");
    msg.className = "msg msg-assistant search-status-msg";

    const inner = document.createElement("div");
    inner.className =
      "msg-content search-status-simple search-status-container-active";

    const sanitizedSearchQueries = this.searchQueries
      ? this.searchQueries
          .map((q) => (typeof q === "string" ? q : ""))
          .filter((q) => q.length > 0)
      : [];
    const queryPart =
      sanitizedSearchQueries && sanitizedSearchQueries.length > 0
        ? ` ${sanitizedSearchQueries.join(", ")}`
        : typeof this.searchQuery === "string" && this.searchQuery
          ? ` ${this.searchQuery}`
          : "";

    const hasValidQuery =
      (typeof this.searchQuery === "string" && this.searchQuery) ||
      sanitizedSearchQueries.length > 0;
    const shinyClass = hasValidQuery ? "shiny-text" : "";
    const statusText = hasValidQuery
      ? "Searching the web for"
      : "Searching the web...";
    const labelShinyClass = hasValidQuery ? "" : "shiny-text";

    inner.innerHTML = `
            <div class="search-status-content">
                <div class="search-status-main">
                    <div class="search-globe-container pulsing">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-globe">
                            <circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>
                        </svg>
                    </div>
                    <span class="search-status-text-base ${labelShinyClass}">${statusText}</span><span class="search-query-text ${shinyClass}">${queryPart}</span>
                </div>
            </div>
        `;

    msg.appendChild(inner);
    responseContainer.appendChild(msg);

    requestAnimationFrame(() => {
      if (responseContainer) {
        responseContainer.scrollTop = responseContainer.scrollHeight;
      }
    });

    return inner;
  }

  ensureCitationsContainer(responseContainer) {
    const lastAssistantMsg = responseContainer.querySelector(
      ".msg-assistant:not(.search-status-msg):last-of-type",
    );
    if (!lastAssistantMsg) return null;

    let existing = lastAssistantMsg.querySelector(".citations-container");
    if (existing) return existing;

    const container = document.createElement("div");
    container.className = "citations-container";

    const title = document.createElement("div");
    title.className = "citations-title";
    title.textContent = "Sources";
    container.appendChild(title);

    const scrollArea = document.createElement("div");
    scrollArea.className = "citations-scroll";

    this.citations.forEach((citation) => {
      const card = document.createElement("div");
      card.className = "citation-card";
      card.dataset.url = citation.url;
      card.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.api?.common?.openExternal) {
          window.api.common.openExternal(citation.url);
        }
      });

      const hostname = new URL(citation.url).hostname;
      const faviconUrl = `https://www.google.com/s2/favicons?domain=${hostname}&sz=32`;

      card.innerHTML = `
                <img src="${faviconUrl}" alt="" class="citation-favicon" />
                <div class="citation-info">
                    <div class="citation-card-title">${citation.title}</div>
                    <div class="citation-domain">${hostname}</div>
                </div>
            `;
      scrollArea.appendChild(card);
    });

    container.appendChild(scrollArea);
    lastAssistantMsg.appendChild(container);

    requestAnimationFrame(() => {
      if (responseContainer) {
        responseContainer.scrollTop = responseContainer.scrollHeight;
      }
    });

    return container;
  }

  resetStreamingParser() {
    this.smdParser = null;
    this.smdContainer = null;
    this.lastProcessedLength = 0;
    this.wordCount = 0;
  }

  renderStreamingMarkdown(responseContainer) {
    try {
      const streamTarget =
        this.ensureAssistantStreamContainer(responseContainer);
      if (!this.smdParser || this.smdContainer !== streamTarget) {
        this.smdContainer = streamTarget;
        streamTarget.innerHTML = "";
        const renderer = default_renderer(this.smdContainer);
        this.smdParser = parser(renderer);
        this.displayBuffer = "";
        this.pendingText = "";
        this.lastProcessedLength = 0;
        this.wordCount = 0;
        this._autoScroll = true;
      }

      this.pendingText = this.currentResponse;

      if (!this.typewriterInterval) {
        const typeNextChunk = () => {
          if (
            !this.isStreaming &&
            this.displayBuffer.length >= this.pendingText.length
          ) {
            this.stop();
            return;
          }

          const nextWordEnd = this.pendingText.indexOf(
            " ",
            this.displayBuffer.length + 1,
          );
          const sliceEnd =
            nextWordEnd === -1 ? this.pendingText.length : nextWordEnd;
          const nextChunk = this.pendingText.slice(
            this.displayBuffer.length,
            sliceEnd,
          );

          if (nextChunk) {
            this.displayBuffer += nextChunk;
            parser_write(this.smdParser, nextChunk);
            this.wordCount++;

            if (this.hljs) {
              this.smdContainer
                .querySelectorAll("pre code:not([data-highlighted])")
                .forEach((block) => {
                  this.hljs.highlightElement(block);
                  block.setAttribute("data-highlighted", "true");
                });
            }
            this.decorateLinks(this.smdContainer);
            this.attachLinkInterceptor();
            this.adjustWindowHeightThrottled();

            if (this._autoScroll) {
              requestAnimationFrame(() => {
                if (responseContainer) {
                  responseContainer.scrollTop = responseContainer.scrollHeight;
                }
              });
            }
          }

          if (
            this.displayBuffer.length < this.pendingText.length ||
            this.isStreaming
          ) {
            this.typewriterInterval = setTimeout(
              typeNextChunk,
              calcDelay(this.wordCount),
            );
          } else {
            this.stop();
          }
        };
        this.typewriterInterval = setTimeout(
          typeNextChunk,
          calcDelay(this.wordCount),
        );
        this.isAnimating = true;
      }
    } catch (err) {
      console.error("Streaming render error:", err);
      this.renderFallbackContent(responseContainer);
    }
  }

  ensureAssistantStreamContainer(responseContainer) {
    let active = responseContainer.querySelector("#assistantStream");
    if (active) return active;

    const lastMsg = responseContainer.lastElementChild;
    let msg =
      lastMsg &&
      lastMsg.classList.contains("msg-assistant") &&
      !lastMsg.classList.contains("search-status-msg")
        ? lastMsg
        : null;

    if (!msg) {
      msg = document.createElement("div");
      msg.className = "msg msg-assistant";
      responseContainer.appendChild(msg);
    }

    const inner = document.createElement("div");
    inner.className = "msg-content";
    inner.id = "assistantStream";

    const copyButton = document.createElement("button");
    copyButton.className = "msg-copy-button";
    copyButton.style.display = "none";
    copyButton.innerHTML = `
            <svg class="copy-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            <svg class="check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M20 6L9 17l-5-5" />
            </svg>
        `;
    copyButton.addEventListener(
      "click",
      () => void this.handleMessageCopy(inner),
    );

    msg.appendChild(inner);
    msg.appendChild(copyButton);
    return inner;
  }

  ensureLoadingContainer(responseContainer) {
    let loading = responseContainer.querySelector("#loadingContainer");
    if (loading) return loading;

    const msg = document.createElement("div");
    msg.className = "msg msg-assistant";
    const inner = document.createElement("div");
    inner.className = "msg-content loading-indicator";
    inner.id = "loadingContainer";
    inner.innerHTML = `
    <div class="thinking-single">
        <div class="thinking-single-dot"></div>
    </div>
        `;

    const copyButton = document.createElement("button");
    copyButton.className = "msg-copy-button";
    copyButton.style.display = "none";
    copyButton.innerHTML = `
            <svg class="copy-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            <svg class="check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M20 6L9 17l-5-5" />
            </svg>
        `;
    copyButton.addEventListener(
      "click",
      () => void this.handleMessageCopy(inner),
    );

    msg.appendChild(inner);
    msg.appendChild(copyButton);
    responseContainer.appendChild(msg);

    requestAnimationFrame(() => {
      if (responseContainer) {
        responseContainer.scrollTop = responseContainer.scrollHeight;
      }
    });

    return inner;
  }

  ensureStreamingLoadingContainer(responseContainer) {
    let loading = responseContainer.querySelector("#streamingLoadingContainer");
    if (loading) return loading;

    const msg = document.createElement("div");
    msg.className = "msg msg-assistant";
    const inner = document.createElement("div");
    inner.className = "msg-content loading-indicator";
    inner.id = "streamingLoadingContainer";
    inner.innerHTML = `
            <div class="thinking-dots">
                <div class="thinking-dot"></div>
                <div class="thinking-dot"></div>
                <div class="thinking-dot"></div>
            </div>
        `;

    const copyButton = document.createElement("button");
    copyButton.className = "msg-copy-button";
    copyButton.style.display = "none";
    copyButton.innerHTML = `
            <svg class="copy-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            <svg class="check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M20 6L9 17l-5-5" />
            </svg>
        `;
    copyButton.addEventListener(
      "click",
      () => void this.handleMessageCopy(inner),
    );

    msg.appendChild(inner);
    msg.appendChild(copyButton);
    responseContainer.appendChild(msg);

    requestAnimationFrame(() => {
      if (responseContainer) {
        responseContainer.scrollTop = responseContainer.scrollHeight;
      }
    });

    return inner;
  }

  appendUserMessage(text, screenshotData = null) {
    const responseContainer = this.responseContainer;
    if (!responseContainer) return;
    const msg = document.createElement("div");
    msg.className = "msg msg-user";
    const inner = document.createElement("div");
    inner.className = "msg-content msg-user-bubble";
    inner.textContent = text;

    const wrapper = document.createElement("div");
    wrapper.className = "msg-user-wrapper";
    wrapper.appendChild(inner);

    const copyButton = document.createElement("button");
    copyButton.className = "msg-copy-button";
    copyButton.innerHTML = `
            <svg class="copy-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            <svg class="check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M20 6L9 17l-5-5" />
            </svg>
        `;
    copyButton.addEventListener(
      "click",
      () => void this.handleMessageCopy(inner),
    );

    msg.appendChild(wrapper);
    msg.appendChild(copyButton);

    if (screenshotData && screenshotData.base64) {
      const screenshotIndicator = document.createElement("div");
      screenshotIndicator.className = "screenshot-indicator";
      const timestamp = new Date(screenshotData.timestamp);
      const formattedDate = timestamp.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      const formattedTime = timestamp.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
      screenshotIndicator.textContent = `Screenshot • ${formattedDate} ${formattedTime}`;
      screenshotIndicator.dataset.screenshotBase64 = screenshotData.base64;
      screenshotIndicator.dataset.timestamp = screenshotData.timestamp;

      screenshotIndicator.addEventListener("mouseenter", () => {
        this.showScreenshotWindow(screenshotData.base64, screenshotIndicator);
      });
      screenshotIndicator.addEventListener("mouseleave", () => {
        this.hideScreenshotWindow();
      });

      wrapper.appendChild(screenshotIndicator);
    }

    responseContainer.appendChild(msg);

    requestAnimationFrame(() => {
      if (responseContainer) {
        responseContainer.scrollTop = responseContainer.scrollHeight;
      }
    });
    this.adjustWindowHeightThrottled();
  }

  addScreenshotIndicatorToLastUserMessage(screenshotData) {
    if (!screenshotData || !screenshotData.base64) return;

    const responseContainer = this.responseContainer;
    if (!responseContainer) return;

    const userMessages = responseContainer.querySelectorAll(".msg-user");
    const lastUserMessage = userMessages[userMessages.length - 1];
    if (!lastUserMessage) return;

    if (lastUserMessage.querySelector(".screenshot-indicator")) return;

    let wrapper = lastUserMessage.querySelector(".msg-user-wrapper");
    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = "msg-user-wrapper";
      const bubble = lastUserMessage.querySelector(".msg-user-bubble");
      if (bubble) {
        bubble.parentNode.insertBefore(wrapper, bubble);
        wrapper.appendChild(bubble);
      } else {
        lastUserMessage.insertBefore(wrapper, lastUserMessage.firstChild);
      }
    }

    const screenshotIndicator = document.createElement("div");
    screenshotIndicator.className = "screenshot-indicator";
    const timestamp = new Date(screenshotData.timestamp);
    const formattedDate = timestamp.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const formattedTime = timestamp.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    screenshotIndicator.textContent = `Screenshot • ${formattedDate} ${formattedTime}`;
    screenshotIndicator.dataset.screenshotBase64 = screenshotData.base64;
    screenshotIndicator.dataset.timestamp = screenshotData.timestamp;

    screenshotIndicator.addEventListener("mouseenter", () => {
      this.showScreenshotWindow(screenshotData.base64, screenshotIndicator);
    });
    screenshotIndicator.addEventListener("mouseleave", () => {
      this.hideScreenshotWindow();
    });

    wrapper.appendChild(screenshotIndicator);
    this.adjustWindowHeightThrottled();
  }

  attachResponseScrollHandler() {
    if (this._scrollHandlerAttached) return;
    const resp = this.responseContainer;
    if (!resp) return;
    this._onResponseScroll = () => {
      const threshold = 24;
      const distanceFromBottom =
        resp.scrollHeight - resp.scrollTop - resp.clientHeight;
      this._autoScroll = distanceFromBottom <= threshold;
    };
    resp.addEventListener("scroll", this._onResponseScroll, { passive: true });
    this._scrollHandlerAttached = true;
  }

  renderFallbackContent(responseContainer) {
    const textToRender = this.currentResponse || "";
    const target = this.ensureAssistantStreamContainer(responseContainer);

    if (this.isLibrariesLoaded && this.marked && this.DOMPurify) {
      try {
        const parsedHtml = this.marked.parse(textToRender);

        const cleanHtml = this.DOMPurify.sanitize(parsedHtml, {
          ALLOWED_TAGS: [
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "p",
            "br",
            "strong",
            "b",
            "em",
            "i",
            "ul",
            "ol",
            "li",
            "blockquote",
            "code",
            "pre",
            "a",
            "img",
            "table",
            "thead",
            "tbody",
            "tr",
            "th",
            "td",
            "hr",
            "sup",
            "sub",
            "del",
            "ins",
          ],
          ALLOWED_ATTR: [
            "href",
            "src",
            "alt",
            "title",
            "class",
            "id",
            "target",
            "rel",
          ],
        });

        target.innerHTML = cleanHtml;

        if (this.hljs) {
          target.querySelectorAll("pre code").forEach((block) => {
            this.hljs.highlightElement(block);
          });
        }

        this.decorateLinks(target);
        this.attachLinkInterceptor();
      } catch (error) {
        console.error("Error in fallback rendering:", error);
        target.textContent = textToRender;
      }
    } else {
      const basicHtml = textToRender
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n\n/g, "</p><p>")
        .replace(/\n/g, "<br>")
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.*?)\*/g, "<em>$1</em>")
        .replace(/`([^`]+)`/g, "<code>$1</code>");

      target.innerHTML = `<p>${basicHtml}</p>`;
      this.decorateLinks(target);
      this.attachLinkInterceptor();
    }

    const msgContainer = target.closest(".msg");
    const copyButton = msgContainer?.querySelector(".msg-copy-button");
    if (copyButton) {
      copyButton.style.display = "flex";
    }
  }

  decorateLinks(container) {
    if (!container) return;
    const anchors = container.querySelectorAll("a");
    anchors.forEach((a) => {
      if (a.dataset.linkDecorated === "true") return;
      a.dataset.linkDecorated = "true";
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
      if (!a.classList.contains("ai-link")) a.classList.add("ai-link");
    });
  }

  attachLinkInterceptor() {
    if (this._linkHandlerAttached) return;
    this._linkHandlerAttached = true;
    console.log("[AskView] Link interceptor attached to shadowRoot");

    this.shadowRoot?.addEventListener("click", (e) => {
      const path = e.composedPath ? e.composedPath() : [];
      let anchor = null;
      for (const el of path) {
        if (el && el.tagName === "A") {
          anchor = el;
          break;
        }
      }

      if (!anchor) return;
      console.log("[AskView] Link clicked:", anchor.href);

      const href = anchor.getAttribute("href") || "";
      if (!href) return;

      const isHttp = /^https?:\/\//i.test(href);
      if (!isHttp) return;

      e.preventDefault();
      e.stopPropagation();
      try {
        if (window.api?.common?.openExternal) {
          window.api.common.openExternal(href);
        } else if (window?.open) {
          window.open(href, "_blank", "noopener");
        }
      } catch (err) {
        console.warn("Failed to open external link:", err);
      }
    });
  }

  requestWindowResize(targetHeight) {
    if (window.api) {
      window.api.askView.adjustWindowHeight({
        winName: "ask",
        height: targetHeight,
      });
    }
  }

  animateHeaderText(text) {
    this.headerAnimating = true;
    this.requestUpdate();

    setTimeout(() => {
      this.headerText = text;
      this.headerAnimating = false;
      this.requestUpdate();
    }, 150);
  }

  startHeaderAnimation() {
    this.animateHeaderText("thinking...");

    if (this.headerAnimationTimeout) {
      clearTimeout(this.headerAnimationTimeout);
    }
  }

  renderMarkdown(content) {
    if (!content) return "";

    if (this.isLibrariesLoaded && this.marked) {
      return this.parseMarkdown(content);
    }

    return content
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/`(.*?)`/g, "<code>$1</code>");
  }

  fixIncompleteMarkdown(text) {
    if (!text) return text;

    const boldCount = (text.match(/\*\*/g) || []).length;
    if (boldCount % 2 === 1) {
      text += "**";
    }

    const italicCount = (text.match(/(?<!\*)\*(?!\*)/g) || []).length;
    if (italicCount % 2 === 1) {
      text += "*";
    }

    const inlineCodeCount = (text.match(/`/g) || []).length;
    if (inlineCodeCount % 2 === 1) {
      text += "`";
    }

    const openBrackets = (text.match(/\[/g) || []).length;
    const closeBrackets = (text.match(/\]/g) || []).length;
    if (openBrackets > closeBrackets) {
      text += "]";
    }

    const openParens = (text.match(/\]\(/g) || []).length;
    const closeParens = (text.match(/\)\s*$/g) || []).length;
    if (openParens > closeParens && text.endsWith("(")) {
      text += ")";
    }

    return text;
  }

  async handleMessageCopy(messageElement) {
    let messageText = messageElement.textContent?.trim() || "";
    if (!messageText) return;

    const msgContainer = messageElement.closest(".msg");
    const citationsContainer = msgContainer?.querySelector(
      ".citations-container",
    );

    if (citationsContainer) {
      const sourceCards = citationsContainer.querySelectorAll(".citation-card");
      if (sourceCards.length > 0) {
        messageText += "\n\nSources:";
        sourceCards.forEach((card) => {
          const title = card
            .querySelector(".citation-card-title")
            ?.textContent?.trim();
          const url = card.dataset.url;
          if (title && url) {
            messageText += `\n- ${title}: ${url}`;
          } else if (url) {
            messageText += `\n- ${url}`;
          }
        });
      }
    }

    try {
      await navigator.clipboard.writeText(messageText);
      console.log("Message copied to clipboard (including sources)");

      const copyButton = msgContainer?.querySelector(".msg-copy-button");
      if (copyButton) {
        copyButton.classList.add("copied");
        setTimeout(() => {
          copyButton.classList.remove("copied");
        }, 1500);
      }
    } catch (err) {
      console.error("Failed to copy message:", err);
    }
  }

  getConversationHistory() {
    const responseContainer = this.responseContainer;
    if (!responseContainer) return "";

    const messages = [];
    const msgBlocks = responseContainer.querySelectorAll(".msg");

    msgBlocks.forEach((block) => {
      const isUser = block.classList.contains("msg-user");
      const isSearchStatus = block.classList.contains("search-status-msg");
      const content = block.querySelector(".msg-content");

      if (isSearchStatus || !content) return;

      const text = content.textContent?.trim() || "";
      if (!text && !block.querySelector(".loading-indicator")) return;

      if (isUser) {
        messages.push(`Question: ${text}`);
      } else {
        let aiText = text;

        const citationsContainer = block.querySelector(".citations-container");
        if (citationsContainer) {
          const sourceCards =
            citationsContainer.querySelectorAll(".citation-card");
          if (sourceCards.length > 0) {
            aiText += "\n\nSources:";
            sourceCards.forEach((card) => {
              const title = card
                .querySelector(".citation-card-title")
                ?.textContent?.trim();
              const url = card.dataset.url;
              if (title && url) {
                aiText += `\n- ${title}: ${url}`;
              } else if (url) {
                aiText += `\n- ${url}`;
              }
            });
          }
        }

        messages.push(`Answer: ${aiText}`);
        messages.push("");
      }
    });

    return messages.join("\n").trim();
  }

  async handleCopy() {
    if (this.copyState === "copied") return;

    let responseToCopy = this.currentResponse;

    if (this.isDOMPurifyLoaded && this.DOMPurify) {
      const testHtml = this.renderMarkdown(responseToCopy);
      this.DOMPurify.sanitize(testHtml);

      if (this.DOMPurify.removed && this.DOMPurify.removed.length > 0) {
        console.warn("Unsafe content detected, copy blocked");
        return;
      }
    }

    const conversationHistory = this.getConversationHistory();
    let textToCopy =
      conversationHistory.length > 0
        ? conversationHistory
        : `Question: ${this.currentQuestion}\n\nAnswer: ${responseToCopy}`;

    if (
      conversationHistory.length === 0 &&
      this.citations &&
      this.citations.length > 0
    ) {
      textToCopy += "\n\nSources:";
      this.citations.forEach((cite) => {
        textToCopy += `\n- ${cite.title}: ${cite.url}`;
      });
    }

    try {
      await navigator.clipboard.writeText(textToCopy);
      console.log("Content copied to clipboard");

      this.copyState = "copied";
      this.requestUpdate();

      if (this.copyTimeout) {
        clearTimeout(this.copyTimeout);
      }

      this.copyTimeout = setTimeout(() => {
        this.copyState = "idle";
        this.requestUpdate();
      }, 1500);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  }

  async handleLineCopy(lineIndex) {
    const originalLines = this.currentResponse.split("\n");
    const lineToCopy = originalLines[lineIndex];

    if (!lineToCopy) return;

    try {
      await navigator.clipboard.writeText(lineToCopy);
      console.log("Line copied to clipboard");

      this.lineCopyState = { ...this.lineCopyState, [lineIndex]: true };
      this.requestUpdate();

      if (this.lineCopyTimeouts && this.lineCopyTimeouts[lineIndex]) {
        clearTimeout(this.lineCopyTimeouts[lineIndex]);
      }

      this.lineCopyTimeouts[lineIndex] = setTimeout(() => {
        const updatedState = { ...this.lineCopyState };
        delete updatedState[lineIndex];
        this.lineCopyState = updatedState;
        this.requestUpdate();
      }, 1500);
    } catch (err) {
      console.error("Failed to copy line:", err);
    }
  }

  async handleInterrupt() {
    console.log("[AskView] User interrupted stream from frontend.");
    this.interrupted = true;
    if (window.api) {
      try {
        await window.api.askView.interruptStream();
        console.log("Interruption signal sent");
      } catch (error) {
        console.error("Failed to send interruption signal:", error);
      }
    }
    this.stop();
  }

  stop() {
    if (this.typewriterInterval) {
      clearTimeout(this.typewriterInterval);
      this.typewriterInterval = null;
    }
    if (this.smdParser) {
      parser_end(this.smdParser);
    }
    this.isStreaming = false;
    this.isAnimating = false;

    const responseContainer = this.responseContainer;

    if (responseContainer) {
      const searchMsgs =
        responseContainer.querySelectorAll(".search-status-msg");
      searchMsgs.forEach((msg) => msg.remove());
    }

    const active = responseContainer?.querySelector("#assistantStream");
    if (active) {
      active.removeAttribute("id");
      const msgContainer = active.closest(".msg");
      const copyButton = msgContainer?.querySelector(".msg-copy-button");
      if (copyButton) {
        copyButton.style.display = "flex";
      }
    }

    if (this.hljs && this.smdContainer) {
      this.smdContainer
        .querySelectorAll("pre code:not([data-highlighted])")
        .forEach((block) => {
          this.hljs.highlightElement(block);
          block.setAttribute("data-highlighted", "true");
        });
    }

    if (responseContainer) {
      this.enhanceCitations(responseContainer, true);
    }

    if (this.interrupted) {
      if (
        responseContainer &&
        !responseContainer.querySelector(".interruption-indicator")
      ) {
        const indicator = document.createElement("div");
        indicator.className = "interruption-indicator";
        indicator.textContent = "Interrupted";
        responseContainer.appendChild(indicator);
        this.adjustWindowHeightThrottled();
      }
    }
    console.log("Typewriter stopped");
  }

  async handleSendText(e, overridingText = "") {
    const textInput = this.shadowRoot?.getElementById("textInput");
    let text = (overridingText || textInput?.value || "").trim();

    if (!text) {
      text = "Assist me";
    }

    if (textInput) {
      textInput.value = "";
    }

    this.appendUserMessage(text);
    this._appendedCurrentQuestion = true;

    this.isSearching = false;
    this.searchCompleted = false;
    this.searchQuery = "";
    this.searchQueries = [];
    this.citations = [];
    this.currentResponse = "";

    if (window.api) {
      window.api.askView
        .sendMessage(text, this.useScreenCapture, this.webSearchEnabled)
        .catch((error) => {
          console.error("Error sending text:", error);
        });
    }
  }

  handleToggleWebSearch() {
    this.webSearchEnabled = !this.webSearchEnabled;
    this.requestUpdate();
  }

  handleToggleScreenCapture() {
    this.useScreenCapture = !this.useScreenCapture;
    if (window.api) {
      window.api.askView.setUseScreenCapture(this.useScreenCapture);
    }
    this.requestUpdate();
  }

  handleTextKeydown(e) {
    if (e.isComposing) {
      return;
    }

    const isPlainEnter =
      e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey;
    const isModifierEnter = e.key === "Enter" && (e.metaKey || e.ctrlKey);

    if (isPlainEnter || isModifierEnter) {
      e.preventDefault();
      void this.handleSendText();
    }
  }

  updated(changedProperties) {
    super.updated(changedProperties);

    if (this.responseContainer) {
      const hasResponse =
        this.isLoading ||
        this.currentResponse ||
        this.isStreaming ||
        this.isSearching;
      this.responseContainer.classList.toggle("hidden", !hasResponse);
    }

    if (
      changedProperties.has("isLoading") ||
      changedProperties.has("isAnalyzing") ||
      changedProperties.has("currentResponse") ||
      changedProperties.has("isSearching") ||
      changedProperties.has("searchCompleted") ||
      changedProperties.has("isStreaming") ||
      changedProperties.has("citations")
    ) {
      this.renderContent();
    }

    if (
      changedProperties.has("showTextInput") ||
      changedProperties.has("isLoading") ||
      changedProperties.has("currentResponse")
    ) {
      this.adjustWindowHeightThrottled();
    }

    if (changedProperties.has("showTextInput") && this.showTextInput) {
      this.focusTextInput();
    }
  }

  firstUpdated() {
    const slot = this.shadowRoot.getElementById("responseContainerSlot");
    if (slot) {
      this.responseContainer = document.createElement("div");
      this.responseContainer.id = "responseContainer";
      this.responseContainer.className = "response-container hidden";
      slot.parentNode.replaceChild(this.responseContainer, slot);

      this.renderContent();
    }

    setTimeout(() => this.adjustWindowHeight(), 300);
  }

  getTruncatedQuestion(question, maxLength = 30) {
    if (!question) return "";
    if (question.length <= maxLength) return question;
    return question.substring(0, maxLength) + "...";
  }

  render() {
    return renderTemplate(this);
  }

  adjustWindowHeight() {
    if (!window.api) return;

    this.updateComplete
      .then(() => {
        const container = this.shadowRoot.querySelector(".ask-container");
        if (!container) return;

        const contentHeight = container.scrollHeight;
        const borderPadding = 10;

        const targetHeight = Math.min(
          650,
          Math.max(50, contentHeight + borderPadding),
        );

        this.windowHeight = targetHeight;
        window.api.askView.adjustWindowHeight({
          winName: "ask",
          height: targetHeight,
        });
      })
      .catch((err) => console.error("AskView adjustWindowHeight error:", err));
  }

  showScreenshotWindow(base64Data, indicatorElement) {
    if (!window.api) return;

    if (this._screenshotHideTimer) {
      clearTimeout(this._screenshotHideTimer);
      this._screenshotHideTimer = null;
    }

    const rect = indicatorElement.getBoundingClientRect();
    const position = {
      x: Math.round(rect.left + window.screenX - 100),
      y: Math.round(rect.bottom + window.screenY + 4),
    };

    console.log("[AskView] showScreenshotWindow called at", Date.now());
    console.log("[AskView] Screenshot window position:", position);
    window.api.askView.showScreenshotWindow(base64Data, position);
  }

  hideScreenshotWindow() {
    if (!window.api) return;

    if (this._screenshotHideTimer) {
      clearTimeout(this._screenshotHideTimer);
      this._screenshotHideTimer = null;
    }

    console.log(
      "[AskView] hideScreenshotWindow called - delegating to windowManager",
    );
    window.api.askView.hideScreenshotWindow();
  }

  cancelHideScreenshotWindow() {
    console.log(
      "[AskView] cancelHideScreenshotWindow called (no-op, timer moved to windowManager)",
    );
  }

  adjustWindowHeightThrottled() {
    if (this.isThrottled) return;

    this.isThrottled = true;
    requestAnimationFrame(() => {
      this.adjustWindowHeight();
      this.isThrottled = false;
    });
  }
}

customElements.define("ask-view", AskView);
