(() => {
  const PRIVACY_CONSENT_KEY = "yuyutsuPrivacyConsent";
  const PRIVACY_CONSENT_VERSION = "2026-08-01";
  const SELECTORS = {
    subject: [
      "h2.hP",
      "[data-thread-perm-id] h2",
      "[role='main'] h2",
    ],
    sender: [
      ".gD[email]",
      "[email][name]",
      "[email]",
    ],
    body: [
      ".a3s.aiL",
      "[role='main'] .a3s",
    ],
    messageContainer: [
      "[data-message-id]",
      ".adn.ads",
      ".h7",
    ].join(", "),
    preview: [
      ".y2",
      ".bog",
      ".g3",
      ".go",
    ],
  };

  let lastFingerprint = "";
  let mutationTimer = null;
  let interactionTimer = null;
  let launcherHost = null;
  let launcherButton = null;
  let activeMessageContainer = null;
  let dismissedContextKey = "";
  let observer = null;
  let observedTarget = null;
  let observationCheckTimer = null;
  let contextInvalidated = false;
  let privacyConsented = null;
  const messageIdentityCache = new WeakMap();

  function stopStaleContext() {
    if (contextInvalidated) return;
    contextInvalidated = true;
    window.clearTimeout(mutationTimer);
    window.clearTimeout(interactionTimer);
    window.clearInterval(observationCheckTimer);
    observer?.disconnect();
    document.removeEventListener("click", handleMessageInteraction, true);
    try {
      chrome.storage?.onChanged?.removeListener(handleStorageChange);
    } catch {
      // The extension APIs may already be detached after an unpacked reload.
    }
    launcherHost?.remove();
    launcherHost = null;
    launcherButton = null;
  }

  function safeRuntimeSend(message) {
    if (contextInvalidated) return Promise.resolve(null);

    try {
      if (!globalThis.chrome?.runtime?.id) {
        stopStaleContext();
        return Promise.resolve(null);
      }

      return chrome.runtime.sendMessage(message).catch((error) => {
        if (/extension context invalidated/i.test(error?.message || "")) {
          stopStaleContext();
        }
        return null;
      });
    } catch {
      stopStaleContext();
      return Promise.resolve(null);
    }
  }

  function withTimeout(promise, timeoutMs = 5_000) {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error("Yuyutsu took too long to open."));
      }, timeoutMs);

      promise.then(
        (value) => {
          window.clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          window.clearTimeout(timer);
          reject(error);
        },
      );
    });
  }

  function setLauncherBusy(isBusy) {
    if (!launcherButton) return;
    launcherButton.disabled = isBusy;
    launcherButton.textContent = isBusy ? "…" : "Y";
    launcherButton.setAttribute("aria-busy", String(isBusy));
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    // Cheap geometry check first: collapsed nodes never reach the expensive
    // getComputedStyle call, which matters on Gmail's large, busy DOM.
    if (element.getClientRects().length === 0) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  function normalizeText(value = "") {
    return value
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function hashText(value) {
    let hash = 2166136261;
    for (const character of String(value || "")) {
      hash ^= character.codePointAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function findVisibleElement(root, selectors) {
    for (const selector of selectors) {
      const candidates = [...root.querySelectorAll(selector)].filter(isVisible);
      const match = candidates.findLast((element) => normalizeText(element.textContent));
      if (match) return match;
    }
    return null;
  }

  function findMessageContainer(element) {
    if (!(element instanceof Element)) return null;
    const fullMessage = element.closest(".adn.ads");
    if (fullMessage) return fullMessage;
    return element.closest("[data-message-id]") || element.closest(".h7");
  }

  function collectUniqueElements(selectors) {
    const seen = new Set();
    const elements = [];
    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        if (seen.has(element)) continue;
        seen.add(element);
        elements.push(element);
      }
    }
    return elements;
  }

  function findMessageBody(container) {
    if (!(container instanceof Element)) return null;
    const selector = SELECTORS.body.join(", ");
    const candidates = [
      ...(container.matches(selector) ? [container] : []),
      ...container.querySelectorAll(selector),
    ];
    return candidates.findLast((element) => normalizeText(element.innerText || element.textContent || "")) || null;
  }

  function findMessagePreview(container) {
    const preview = findVisibleElement(container, SELECTORS.preview);
    return normalizeText(preview?.textContent || "");
  }

  function collectMessageContainers() {
    const seen = new Set();
    const containers = [];

    for (const candidate of document.querySelectorAll(SELECTORS.messageContainer)) {
      const container = findMessageContainer(candidate) || candidate;
      if (seen.has(container)) continue;
      seen.add(container);
      containers.push(container);
    }

    for (const body of collectUniqueElements(SELECTORS.body)) {
      const container = findMessageContainer(body);
      if (!container || seen.has(container)) continue;
      seen.add(container);
      containers.push(container);
    }

    return containers.sort((left, right) => {
      if (left === right) return 0;
      return left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
  }

  function collectVisibleMessages() {
    const messages = [];
    const seenIdentities = new Set();

    for (const container of collectMessageContainers()) {
      const element = findMessageBody(container);
      const text = normalizeText(element?.innerText || element?.textContent || "").slice(0, 8_000);
      const fallbackPreview = findMessagePreview(container);
      if (!text && !fallbackPreview) continue;
      const message = {
        element,
        container,
        text,
        preview: (text || fallbackPreview).slice(0, 120),
      };
      const sender = getSenderForMessage(message);
      message.identity = getMessageIdentity(message, sender);
      if (seenIdentities.has(message.identity)) continue;
      seenIdentities.add(message.identity);
      messages.push(message);
    }

    return messages;
  }

  function selectActiveMessage(messages) {
    if (!messages.length) return null;

    if (activeMessageContainer && !activeMessageContainer.isConnected) {
      activeMessageContainer = null;
    }

    if (activeMessageContainer) {
      const interactedMessage = messages.findLast(({ element, container }) => (
        container === activeMessageContainer
        || activeMessageContainer.contains?.(element)
        || container?.contains?.(activeMessageContainer)
      ));
      if (interactedMessage) return interactedMessage;
    }

    return messages.at(-1);
  }

  function getSenderForMessage(message) {
    const senderElement = message?.container
      ? findVisibleElement(message.container, SELECTORS.sender)
        || SELECTORS.sender.map((selector) => message.container.querySelector(selector)).find(Boolean)
      : null;
    const fallbackSender = senderElement || findVisibleElement(document, SELECTORS.sender);

    return {
      senderName: normalizeText(fallbackSender?.getAttribute("name") || fallbackSender?.textContent || ""),
      senderEmail: normalizeText(fallbackSender?.getAttribute("email") || ""),
    };
  }

  function getMessageIdentity(message, sender) {
    const container = message?.container;
    const declaredId = normalizeText(
      container?.getAttribute("data-message-id")
      || container?.getAttribute("data-legacy-message-id")
      || container?.querySelector?.("[data-message-id]")?.getAttribute("data-message-id")
      || "",
    );

    if (declaredId) return `id:${declaredId}`;
    if (container && messageIdentityCache.has(container)) {
      return messageIdentityCache.get(container);
    }
    const identityText = message?.text || message?.preview || "";
    const identity = "hash:" + hashText(sender.senderEmail + "|" + sender.senderName + "|" + identityText.slice(0, 600));
    if (container) messageIdentityCache.set(container, identity);
    return identity;
  }

  function getConversationEntries(messages, activeMessage) {
    if (!activeMessage) return [];
    const activeIndex = messages.indexOf(activeMessage);
    if (activeIndex < 0) return [];
    const indexes = globalThis.YuyutsuGmailContext
      ?.getConversationWindowIndexes(messages.length, activeIndex, 5) || [];
    return indexes.map((index) => ({ message: messages[index], index }));
  }

  function buildConversationContext(messages, activeMessage) {
    if (!activeMessage) return { body: "", emailNumbers: [] };
    const includedEmails = getConversationEntries(messages, activeMessage)
      .filter(({ message }) => message.text);

    const perEmailBudget = Math.floor(12_000 / Math.max(1, includedEmails.length));
    const activeIndex = messages.indexOf(activeMessage);
    const body = includedEmails.map(({ message, index }) => {
      const sender = getSenderForMessage(message);
      const senderLabel = sender.senderName || sender.senderEmail || "Unknown sender";
      const role = message === activeMessage
        ? "Selected email"
        : index < activeIndex
          ? "Earlier email"
          : "Later email";
      const emailText = message.text.length > perEmailBudget
        ? message.text.slice(-perEmailBudget)
        : message.text;
      return "--- " + role + " " + (index + 1) + " from " + senderLabel + " ---\n\n" + emailText;
    }).join("\n\n");

    return {
      body,
      emailNumbers: includedEmails.map(({ index }) => index + 1),
    };
  }

  function extractEmailContext() {
    const subjectElement = findVisibleElement(document, SELECTORS.subject);
    const messages = collectVisibleMessages();
    const activeMessage = selectActiveMessage(messages);
    const subject = normalizeText(subjectElement?.textContent || "");
    const sender = getSenderForMessage(activeMessage);
    const selectedMessageIndex = Math.max(0, messages.indexOf(activeMessage));
    const messageChoices = messages.map((message, index) => {
      const messageSender = getSenderForMessage(message);
      return {
        identity: message.identity || getMessageIdentity(message, messageSender),
        number: index + 1,
        senderName: messageSender.senderName,
        senderEmail: messageSender.senderEmail,
        preview: message.preview.replace(/\s+/g, " ").slice(0, 120),
        isLoaded: Boolean(message.text),
      };
    });
    const gmailThreadKey = `${location.pathname}${location.hash}`;
    const messageIdentity = messageChoices[selectedMessageIndex]?.identity
      || getMessageIdentity(activeMessage, sender);
    const contextKey = `${gmailThreadKey}::${messageIdentity}`;
    const selectedBody = activeMessage?.text || "";
    const conversation = buildConversationContext(messages, activeMessage);

    return {
      isEmailOpen: Boolean(subject && activeMessage),
      dismissed: false,
      subject,
      ...sender,
      body: selectedBody,
      selectedBody,
      conversationBody: conversation.body,
      conversationEmailNumbers: conversation.emailNumbers,
      selectedMessageIdentity: messageIdentity,
      selectedMessageNumber: activeMessage ? selectedMessageIndex + 1 : 0,
      messageCount: messageChoices.length,
      messageChoices,
      threadKey: contextKey,
      gmailThreadKey,
      capturedAt: Date.now(),
    };
  }

  function createUnavailableContext({ consentRequired = false, dismissed = false } = {}) {
    return {
      isEmailOpen: false,
      consentRequired,
      dismissed,
      subject: "",
      senderName: "",
      senderEmail: "",
      body: "",
      selectedBody: "",
      conversationBody: "",
      conversationEmailNumbers: [],
      selectedMessageIdentity: "",
      selectedMessageNumber: 0,
      messageCount: 0,
      messageChoices: [],
      threadKey: "",
      gmailThreadKey: `${location.pathname}${location.hash}`,
      capturedAt: Date.now(),
    };
  }

  async function hasPrivacyConsent({ refresh = false } = {}) {
    if (!refresh && typeof privacyConsented === "boolean") return privacyConsented;
    try {
      const result = await chrome.storage.local.get(PRIVACY_CONSENT_KEY);
      privacyConsented = result[PRIVACY_CONSENT_KEY]?.version === PRIVACY_CONSENT_VERSION;
    } catch {
      privacyConsented = false;
    }
    return privacyConsented;
  }

  function handleStorageChange(changes, areaName) {
    if (areaName !== "local" || !changes[PRIVACY_CONSENT_KEY]) return;
    privacyConsented = changes[PRIVACY_CONSENT_KEY].newValue?.version === PRIVACY_CONSENT_VERSION;
    dismissedContextKey = "";
    lastFingerprint = "";
    if (privacyConsented) publishContext(true);
  }

  function getContextForPanel() {
    const context = extractEmailContext();

    if (dismissedContextKey && context.threadKey !== dismissedContextKey) {
      dismissedContextKey = "";
    }

    if (dismissedContextKey && context.threadKey === dismissedContextKey) {
      return {
        ...createUnavailableContext({ dismissed: true }),
        threadKey: context.threadKey,
        gmailThreadKey: context.gmailThreadKey,
      };
    }

    return context;
  }

  async function publishContext(force = false) {
    if (contextInvalidated) return;

    try {
      if (!globalThis.chrome?.runtime?.id) {
        stopStaleContext();
        return;
      }
    } catch {
      stopStaleContext();
      return;
    }

    if (!await hasPrivacyConsent()) return;
    if (contextInvalidated) return;

    const context = getContextForPanel();
    const fingerprint = JSON.stringify([
      context.threadKey,
      context.dismissed,
      context.subject,
      context.senderEmail,
      context.selectedBody?.slice(-500) || "",
      context.conversationBody?.slice(-500) || "",
      context.messageChoices?.map((message) => message.identity).join("|") || "",
    ]);

    if (!force && fingerprint === lastFingerprint) return;
    lastFingerprint = fingerprint;
    safeRuntimeSend({ type: "YUYUTSU_EMAIL_CONTEXT", context });
  }

  function handleMessageInteraction(event) {
    const container = findMessageContainer(event.target);
    if (!container) return;

    activeMessageContainer = container;
    window.clearTimeout(interactionTimer);
    interactionTimer = window.setTimeout(() => publishContext(true), 220);
  }

  function waitForGmail(delay = 650) {
    return new Promise((resolve) => window.setTimeout(resolve, delay));
  }

  function expandMessage(message) {
    const header = message.container?.querySelector?.(".gE, .h7") || message.container;
    try {
      header?.click?.();
    } catch {
      // Gmail may replace a message node while it is expanding.
    }
  }

  async function selectMessageByIdentity(identity) {
    let messages = collectVisibleMessages();
    const selectedIndex = messages.findIndex((message) => message.identity === identity);
    let selectedMessage = messages[selectedIndex];
    if (!selectedMessage) return null;

    activeMessageContainer = selectedMessage.container;
    if (!selectedMessage.text) {
      expandMessage(selectedMessage);
      await waitForGmail();
      messages = collectVisibleMessages();
      selectedMessage = messages.find((message) => message.identity === identity)
        || messages[selectedIndex];
      if (!selectedMessage?.text) return null;
      activeMessageContainer = selectedMessage.container;
    }

    dismissedContextKey = "";
    lastFingerprint = "";
    return getContextForPanel();
  }

  async function prepareConversationByIdentity(identity) {
    let messages = collectVisibleMessages();
    let selectedIndex = messages.findIndex((message) => message.identity === identity);
    if (selectedIndex < 0) return { context: null, missingNumbers: [] };
    const originalSelectedIndex = selectedIndex;

    activeMessageContainer = messages[selectedIndex].container;
    const requiredMessages = getConversationEntries(messages, messages[selectedIndex])
      .map(({ message }) => message);
    const missingMessages = requiredMessages.filter((message) => !message.text);
    for (const message of missingMessages) expandMessage(message);

    if (missingMessages.length) await waitForGmail(800);

    messages = collectVisibleMessages();
    selectedIndex = messages.findIndex((message) => message.identity === identity);
    if (selectedIndex < 0 && messages[originalSelectedIndex]) {
      selectedIndex = originalSelectedIndex;
    }
    if (selectedIndex < 0) return { context: null, missingNumbers: [] };
    activeMessageContainer = messages[selectedIndex].container;
    const missingNumbers = getConversationEntries(messages, messages[selectedIndex])
      .filter(({ message }) => !message.text)
      .map(({ index }) => index + 1);

    dismissedContextKey = "";
    lastFingerprint = "";
    return { context: getContextForPanel(), missingNumbers };
  }

  function createLauncher() {
    if (contextInvalidated) return null;
    if (launcherHost) return launcherHost;

    launcherHost = document.createElement("div");
    launcherHost.id = "yuyutsu-launcher-host";
    launcherHost.style.display = "none";
    launcherHost.style.position = "fixed";
    launcherHost.style.right = "16px";
    launcherHost.style.top = "50%";
    launcherHost.style.width = "48px";
    launcherHost.style.height = "48px";
    launcherHost.style.transform = "translateY(-50%)";
    launcherHost.style.zIndex = "2147483647";

    const shadow = launcherHost.attachShadow({ mode: "closed" });
    launcherButton = document.createElement("button");
    launcherButton.type = "button";
    launcherButton.setAttribute("aria-label", "Open Yuyutsu");
    launcherButton.setAttribute("aria-busy", "false");
    launcherButton.textContent = "Y";

    const style = document.createElement("style");
    style.textContent = `
      button {
        width: 48px;
        height: 48px;
        border: 1px solid rgba(255, 255, 255, 0.45);
        border-radius: 16px;
        color: #ffffff;
        background: linear-gradient(145deg, #6d5dfc, #26b5a6);
        box-shadow: 0 12px 30px rgba(40, 35, 95, 0.28);
        font: 700 18px/1 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        cursor: pointer;
        transition: transform 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
      }

      button:hover {
        transform: translateY(-2px);
        box-shadow: 0 16px 34px rgba(40, 35, 95, 0.34);
      }

      button:disabled {
        cursor: wait;
        opacity: 0.72;
      }

      button:focus-visible {
        outline: 3px solid rgba(109, 93, 252, 0.35);
        outline-offset: 3px;
      }
    `;

    launcherButton.addEventListener("click", async () => {
      if (launcherButton?.disabled || contextInvalidated) return;
      setLauncherBusy(true);

      try {
        const response = await withTimeout(
          safeRuntimeSend({ type: "YUYUTSU_OPEN_PANEL" }),
        );
        if (!response?.ok) throw new Error(response?.error || "Yuyutsu could not open.");
      } catch {
        // The toolbar icon remains a fallback if Chrome rejects a restore.
      } finally {
        if (!contextInvalidated) setLauncherBusy(false);
      }
    });

    shadow.append(style, launcherButton);
    document.documentElement.appendChild(launcherHost);
    return launcherHost;
  }

  try {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "YUYUTSU_SELECT_MESSAGE") {
        selectMessageByIdentity(message.identity).then((context) => {
          sendResponse(context
            ? { ok: true, context }
            : { ok: false, error: "Open that email in Gmail and try again." });
        });
        return true;
      }

      if (message?.type === "YUYUTSU_PREPARE_CONVERSATION") {
        prepareConversationByIdentity(message.identity).then(({ context, missingNumbers }) => {
          if (!context) {
            sendResponse({ ok: false, error: "That Gmail conversation is no longer available." });
            return;
          }
          if (missingNumbers.length) {
            sendResponse({
              ok: false,
              error: "Open email " + missingNumbers.join(", ") + " in Gmail, then choose Opened emails again.",
            });
            return;
          }
          sendResponse({ ok: true, context });
        });
        return true;
      }

      if (message?.type === "YUYUTSU_GET_EMAIL_CONTEXT") {
        hasPrivacyConsent().then((consented) => {
          sendResponse({
            context: consented
              ? getContextForPanel()
              : createUnavailableContext({ consentRequired: true }),
          });
        });
        return true;
      }

      if (message?.type === "YUYUTSU_FORGET_EMAIL_CONTEXT") {
        const context = extractEmailContext();
        if (context.isEmailOpen) {
          dismissedContextKey = context.threadKey;
        }
        lastFingerprint = "";
        publishContext(true);
        sendResponse({ ok: true });
        return false;
      }

      if (message?.type === "YUYUTSU_RESTORE_EMAIL_CONTEXT") {
        dismissedContextKey = "";
        lastFingerprint = "";
        sendResponse({ ok: true, context: getContextForPanel() });
        return false;
      }

      if (message?.type === "YUYUTSU_PRIVACY_CONSENT_UPDATED") {
        privacyConsented = Boolean(message.consented);
        dismissedContextKey = "";
        lastFingerprint = "";
        if (privacyConsented) {
          publishContext(true);
        }
        sendResponse({ ok: true });
        return false;
      }

      if (message?.type === "YUYUTSU_SHOW_LAUNCHER") {
        const launcher = createLauncher();
        setLauncherBusy(false);
        if (launcher) launcher.style.display = "block";
        sendResponse({ ok: Boolean(launcher) });
        return false;
      }

      if (message?.type === "YUYUTSU_HIDE_LAUNCHER") {
        setLauncherBusy(false);
        if (launcherHost) launcherHost.style.display = "none";
        sendResponse({ ok: true });
        return false;
      }

      return false;
    });
  } catch {
    stopStaleContext();
    return;
  }

  document.addEventListener("click", handleMessageInteraction, true);
  chrome.storage.onChanged.addListener(handleStorageChange);

  observer = new MutationObserver(() => {
    window.clearTimeout(mutationTimer);
    mutationTimer = window.setTimeout(() => publishContext(false), 450);
  });

  // Prefer Gmail's main conversation region so we ignore churn elsewhere. A
  // lightweight periodic check reconnects the observer if Gmail replaces that
  // region during its single-page navigation lifecycle.
  function ensureObservationTarget() {
    const target = document.querySelector("[role='main']") || document.documentElement;
    if (target === observedTarget) return;
    observer.disconnect();
    observer.observe(target, { childList: true, subtree: true });
    observedTarget = target;
  }

  ensureObservationTarget();
  observationCheckTimer = window.setInterval(ensureObservationTarget, 2_000);

  createLauncher();
  publishContext(true);
})();
