import {
  clearAllLocalData,
  clearTabState,
  getProfile,
  getTabState,
  hasPrivacyConsent,
  recordFeedback,
  savePrivacyConsent,
  saveProfile,
  saveTabState,
} from "./storage.js";
import {
  buildStyleProfile,
  generateReply,
  getLocalAIAvailability,
} from "./prompt-engine.js";
import {
  DEFAULT_CONTEXT_MODE,
  getContextModeHint,
  getReplyContext,
  normalizeContextMode,
} from "./context-scope.js";

const elements = {
  screens: [...document.querySelectorAll("[data-screen]")],
  viewButtons: [...document.querySelectorAll("[data-view]")],
  emptyState: document.querySelector("#empty-state"),
  emptyTitle: document.querySelector("#empty-title"),
  emptyDescription: document.querySelector("#empty-description"),
  consentButton: document.querySelector("#consent-button"),
  resumeEmailButton: document.querySelector("#resume-email-button"),
  emailWorkspace: document.querySelector("#email-workspace"),
  emailSubject: document.querySelector("#email-subject"),
  emailSender: document.querySelector("#email-sender"),
  messagePickerRow: document.querySelector("#message-picker-row"),
  selectedEmailCard: document.querySelector("#selected-email-card"),
  selectedEmailPosition: document.querySelector("#selected-email-position"),
  selectedEmailSender: document.querySelector("#selected-email-sender"),
  selectedEmailPreview: document.querySelector("#selected-email-preview"),
  messagePicker: document.querySelector("#message-picker-select"),
  cancelButton: document.querySelector("#cancel-button"),
  contextMode: document.querySelector("#context-mode-select"),
  contextModeHint: document.querySelector("#context-mode-hint"),
  generateButton: document.querySelector("#generate-button"),
  generateLabel: document.querySelector("#generate-label"),
  replySection: document.querySelector("#reply-section"),
  replyOutput: document.querySelector("#reply-output"),
  copyButton: document.querySelector("#copy-button"),
  regenerateButton: document.querySelector("#regenerate-button"),
  replyActionStatus: document.querySelector("#reply-action-status"),
  generationError: document.querySelector("#generation-error"),
  feedbackButton: document.querySelector("#feedback-button"),
  feedbackSubject: document.querySelector("#feedback-subject"),
  ratingButtons: [...document.querySelectorAll(".rating-button")],
  feedbackNote: document.querySelector("#feedback-note"),
  feedbackForm: document.querySelector("#feedback-form"),
  feedbackError: document.querySelector("#feedback-error"),
  settingsForm: document.querySelector("#settings-form"),
  styleOptionButtons: [...document.querySelectorAll("[data-style-key][data-style-value]")],
  signatureEnabled: document.querySelector("#signature-enabled"),
  signatureContent: document.querySelector("#signature-content"),
  writingSamples: document.querySelector("#writing-samples"),
  styleProfile: document.querySelector("#style-profile"),
  buildProfileButton: document.querySelector("#build-profile-button"),
  profileError: document.querySelector("#profile-error"),
  clearDataButton: document.querySelector("#clear-data-button"),
  minimizeButton: document.querySelector("#minimize-button"),
  modelStatus: document.querySelector("#model-status"),
  modelStatusText: document.querySelector("#model-status-text"),
  modelProgress: document.querySelector("#model-progress"),
  modelProgressBar: document.querySelector("#model-progress-bar"),
  toast: document.querySelector("#toast"),
};

// Captured once so the "Analyze my writing" button can be restored after a run
// without duplicating its icon markup here (which would drift from the HTML).
const buildProfileButtonMarkup = elements.buildProfileButton.innerHTML;

const state = {
  activeTabId: null,
  context: null,
  dismissed: false,
  contextMode: DEFAULT_CONTEXT_MODE,
  draft: "",
  rating: null,
  feedbackNote: "",
  profile: null,
  privacyConsented: false,
  generating: false,
  generationVersion: 0,
  generationController: null,
  buildingProfile: false,
  profileController: null,
  toastTimer: null,
  profileSaveQueue: Promise.resolve(),
};

function clearDraftState() {
  state.draft = "";
  state.rating = null;
  state.feedbackNote = "";
}

function invalidateGeneration() {
  state.generationVersion += 1;
  state.generationController?.abort();
  state.generationController = null;
  if (state.generating) setGenerationBusy(false);
}

function setView(view) {
  if (!state.privacyConsented && view !== "consent") return;
  if (view === "feedback" && !state.draft) return;

  for (const screen of elements.screens) {
    screen.hidden = screen.dataset.screen !== view;
  }

  for (const button of elements.viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
}

function setInlineError(element, message = "") {
  element.textContent = message;
  element.hidden = !message;
}

function showToast(message) {
  window.clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 2_800);
}

function setModelStatus(message = "", progress = null) {
  elements.modelStatusText.textContent = message;
  elements.modelStatus.hidden = !message;

  const hasProgress = Number.isFinite(progress);
  elements.modelProgress.hidden = !hasProgress;
  elements.modelProgressBar.style.width = hasProgress ? `${Math.max(0, Math.min(100, progress))}%` : "0";
}

function formatSender(context) {
  if (context.senderName && context.senderEmail && context.senderName !== context.senderEmail) {
    return `${context.senderName} · ${context.senderEmail}`;
  }
  return context.senderName || context.senderEmail || "Sender unavailable";
}

function formatEmailChoice(choice, total) {
  const sender = choice.senderName || choice.senderEmail || "Unknown sender";
  const shortSender = sender.length > 24 ? sender.slice(0, 21) + "…" : sender;
  return "Email " + choice.number + " of " + total + " · " + shortSender;
}

function renderMessagePicker() {
  const choices = Array.isArray(state.context?.messageChoices)
    ? state.context.messageChoices
    : [];
  const selectedIdentity = state.context?.selectedMessageIdentity || "";

  elements.messagePicker.replaceChildren();
  for (const choice of choices) {
    const option = document.createElement("option");
    option.value = choice.identity;
    option.textContent = formatEmailChoice(choice, choices.length);
    option.selected = choice.identity === selectedIdentity;
    elements.messagePicker.appendChild(option);
  }

  const selectedChoice = choices.find((choice) => choice.identity === selectedIdentity);
  elements.messagePickerRow.hidden = choices.length <= 1;
  elements.messagePicker.disabled = state.generating || choices.length <= 1;
  elements.selectedEmailCard.hidden = !selectedChoice;
  elements.selectedEmailPosition.textContent = selectedChoice
    ? "Email " + selectedChoice.number + " of " + choices.length
    : "";
  elements.selectedEmailSender.textContent = selectedChoice
    ? selectedChoice.senderName || selectedChoice.senderEmail || "Unknown sender"
    : "";
  elements.selectedEmailPreview.textContent = selectedChoice
    ? selectedChoice.preview || "Email preview unavailable"
    : "";
}

function renderContextScope() {
  elements.contextMode.value = state.contextMode;
  elements.contextModeHint.textContent = getContextModeHint(state.context, state.contextMode);
}

function renderContext() {
  const hasEmail = Boolean(state.context?.isEmailOpen);
  elements.emptyState.hidden = hasEmail;
  elements.emailWorkspace.hidden = !hasEmail;
  elements.resumeEmailButton.hidden = !state.dismissed;
  renderMessagePicker();
  renderContextScope();

  if (!hasEmail) {
    elements.emptyTitle.textContent = state.dismissed ? "Email context cleared" : "Open an email in Gmail";
    elements.emptyDescription.textContent = state.dismissed
      ? "Open another email in this conversation, or use the current email again."
      : "Yuyutsu will use the email you select in the active Gmail tab.";
    elements.feedbackButton.disabled = true;
    elements.replySection.hidden = true;
    return;
  }

  elements.emailSubject.textContent = state.context.subject;
  elements.emailSender.textContent = formatSender(state.context);
  elements.feedbackSubject.textContent = state.context.subject;
  renderDraft();
}

function renderDraft() {
  const hasDraft = Boolean(state.draft);
  elements.replySection.hidden = !hasDraft;
  elements.replyOutput.textContent = state.draft;
  elements.feedbackButton.disabled = !hasDraft;
  elements.feedbackNote.value = state.feedbackNote || "";

  for (const button of elements.ratingButtons) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.rating) === state.rating));
  }
}

function renderReplyStyle() {
  const settings = state.profile?.settings || {};
  for (const button of elements.styleOptionButtons) {
    const selected = settings[button.dataset.styleKey] === button.dataset.styleValue;
    button.setAttribute("aria-pressed", String(selected));
  }
}

function renderProfile() {
  const profile = state.profile;
  if (!profile) return;

  renderReplyStyle();
  elements.signatureEnabled.checked = Boolean(profile.signature?.enabled);
  elements.signatureContent.value = profile.signature?.content || "";
  elements.writingSamples.value = profile.writingSamples || "";
  elements.styleProfile.value = profile.styleProfile || "";
}

function getProfileFromForm() {
  return {
    ...state.profile,
    settings: { ...state.profile.settings },
    signature: {
      enabled: elements.signatureEnabled.checked,
      content: elements.signatureContent.value.trim(),
    },
    writingSamples: elements.writingSamples.value.trim(),
    styleProfile: elements.styleProfile.value.trim(),
  };
}

async function persistCurrentTabState() {
  if (!state.activeTabId || !state.context?.threadKey) return;
  await saveTabState(state.activeTabId, {
    threadKey: state.context.threadKey,
    draft: state.draft,
    rating: state.rating,
    feedbackNote: state.feedbackNote,
    contextMode: state.contextMode,
  });
}

async function loadContextForTab(tabId, context) {
  if (tabId !== state.activeTabId) return;

  const previousThreadKey = state.context?.threadKey || "";
  const nextThreadKey = context?.isEmailOpen ? context.threadKey : "";
  if (state.generating && previousThreadKey && previousThreadKey === nextThreadKey) {
    state.context = context;
    renderMessagePicker();
    renderContextScope();
    return;
  }
  if (state.generating && previousThreadKey !== nextThreadKey) {
    invalidateGeneration();
    setModelStatus();
  }

  state.context = context?.isEmailOpen ? context : null;
  state.dismissed = Boolean(context?.dismissed);
  state.contextMode = DEFAULT_CONTEXT_MODE;
  clearDraftState();

  if (state.context) {
    const stored = await getTabState(tabId);
    if (tabId !== state.activeTabId) return;

    if (stored?.threadKey === state.context.threadKey) {
      state.draft = stored.draft || "";
      state.rating = stored.rating || null;
      state.feedbackNote = stored.feedbackNote || "";
      state.contextMode = normalizeContextMode(stored.contextMode);
    } else if (stored) {
      await clearTabState(tabId);
    }
  }

  setInlineError(elements.generationError);
  elements.replyActionStatus.textContent = "";
  setView("main");
  renderContext();
}

async function refreshActiveTab() {
  if (!state.privacyConsented) return;
  if (state.generating) invalidateGeneration();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.activeTabId = tab?.id || null;
  state.context = null;
  state.dismissed = false;
  state.contextMode = DEFAULT_CONTEXT_MODE;
  clearDraftState();
  renderContext();

  if (!tab?.id) return;

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "YUYUTSU_HIDE_LAUNCHER" });
    const response = await chrome.tabs.sendMessage(tab.id, { type: "YUYUTSU_GET_EMAIL_CONTEXT" });
    await loadContextForTab(tab.id, response?.context);
  } catch {
    await loadContextForTab(tab.id, null);
  }
}

function setGenerationBusy(isBusy, label = "Reply like me") {
  state.generating = isBusy;
  for (const button of elements.styleOptionButtons) button.disabled = isBusy;
  elements.generateButton.disabled = isBusy;
  elements.regenerateButton.disabled = isBusy;
  elements.minimizeButton.disabled = isBusy;
  elements.messagePicker.disabled = isBusy || (state.context?.messageChoices?.length || 0) <= 1;
  elements.contextMode.disabled = isBusy;
  elements.generateLabel.textContent = isBusy ? "Writing your reply…" : label;
  elements.replyOutput.classList.toggle("is-streaming", isBusy);
}

async function createReply() {
  if (state.generating || !state.context || !state.profile) return;

  const generationVersion = ++state.generationVersion;
  const generationController = new AbortController();
  state.generationController = generationController;
  const targetTabId = state.activeTabId;
  const targetContext = getReplyContext(state.context, state.contextMode);
  const targetProfile = getProfileFromForm();

  setGenerationBusy(true);
  setInlineError(elements.generationError);
  elements.replyActionStatus.textContent = "";
  clearDraftState();
  elements.feedbackButton.disabled = true;
  elements.replySection.hidden = false;
  elements.replyOutput.textContent = "";

  try {
    const availability = await getLocalAIAvailability();
    if (availability === "unavailable") {
      throw new Error("Chrome's local writing model is unavailable. Update Chrome and check that this computer meets the local AI requirements.");
    }

    const needsModelDownload = availability === "downloadable" || availability === "downloading";
    if (needsModelDownload) {
      setModelStatus("Downloading Chrome’s writing model…", 0);
    }

    const draft = await generateReply({
      context: targetContext,
      profile: targetProfile,
      signal: generationController.signal,
      onDownload: needsModelDownload
        ? (progress) => {
            if (state.generationVersion === generationVersion) {
              setModelStatus(`Downloading Chrome’s writing model… ${progress}%`, progress);
            }
          }
        : undefined,
      onText(text) {
        if (
          state.generationVersion === generationVersion
          && state.activeTabId === targetTabId
          && state.context?.threadKey === targetContext.threadKey
        ) {
          elements.replyOutput.textContent = text;
        }
      },
    });

    if (state.generationVersion !== generationVersion) return;
    if (!draft) throw new Error("The local model returned an empty reply. Please try again.");

    await saveTabState(targetTabId, {
      threadKey: targetContext.threadKey,
      draft,
      rating: null,
      feedbackNote: "",
      contextMode: state.contextMode,
    });

    if (
      state.generationVersion === generationVersion
      && state.activeTabId === targetTabId
      && state.context?.threadKey === targetContext.threadKey
    ) {
      state.draft = draft;
      state.rating = null;
      state.feedbackNote = "";
      elements.replyOutput.textContent = draft;
      elements.feedbackButton.disabled = false;
      elements.replyActionStatus.textContent = "New reply ready";
    }

    setModelStatus();
  } catch (error) {
    if (error?.name === "AbortError") return;
    if (
      state.generationVersion === generationVersion
      && state.activeTabId === targetTabId
      && state.context?.threadKey === targetContext.threadKey
    ) {
      state.draft = "";
      elements.replySection.hidden = true;
      setInlineError(elements.generationError, error.message || "Yuyutsu could not generate a reply.");
      setModelStatus();
    }
  } finally {
    if (state.generationVersion === generationVersion) {
      state.generationController = null;
      setGenerationBusy(false);
    }
  }
}

async function copyReply() {
  if (!state.draft) return;
  try {
    await navigator.clipboard.writeText(state.draft);
    elements.replyActionStatus.textContent = "Copied";
  } catch {
    elements.replyActionStatus.textContent = "Select the reply and copy it manually";
  }
}

async function cancelCurrentEmail() {
  if (!state.activeTabId || !state.context) return;

  const targetTabId = state.activeTabId;
  invalidateGeneration();

  try {
    await chrome.tabs.sendMessage(targetTabId, { type: "YUYUTSU_FORGET_EMAIL_CONTEXT" });
  } catch {
    // The panel still clears its own in-memory and temporary state below.
  }

  await clearTabState(targetTabId);
  if (state.activeTabId !== targetTabId) return;

  state.context = null;
  state.dismissed = true;
  state.contextMode = DEFAULT_CONTEXT_MODE;
  clearDraftState();
  setInlineError(elements.generationError);
  setModelStatus();
  setView("main");
  renderContext();
  showToast("Email context and temporary draft cleared");
}

async function selectMessage() {
  if (state.generating || !state.activeTabId || !state.context) return;

  const identity = elements.messagePicker.value;
  if (!identity || identity === state.context.selectedMessageIdentity) return;
  elements.messagePicker.disabled = true;

  try {
    const response = await chrome.tabs.sendMessage(state.activeTabId, {
      type: "YUYUTSU_SELECT_MESSAGE",
      identity,
    });
    if (!response?.ok || !response.context?.isEmailOpen) {
      throw new Error(response?.error || "That email could not be selected.");
    }

    await loadContextForTab(state.activeTabId, response.context);
    showToast("Email " + response.context.selectedMessageNumber + " selected");
  } catch (error) {
    renderMessagePicker();
    showToast(error.message || "That email could not be selected.");
  }
}

async function changeContextMode() {
  if (!state.context) return;

  const nextMode = normalizeContextMode(elements.contextMode.value);
  if (nextMode === state.contextMode) return;

  if (nextMode === "conversation") {
    elements.contextMode.disabled = true;
    try {
      const response = await chrome.tabs.sendMessage(state.activeTabId, {
        type: "YUYUTSU_PREPARE_CONVERSATION",
        identity: state.context.selectedMessageIdentity,
      });
      if (!response?.ok || !response.context?.isEmailOpen) {
        throw new Error(response?.error || "Opened emails could not be loaded.");
      }
      state.context = response.context;
    } catch (error) {
      elements.contextMode.value = state.contextMode;
      elements.contextMode.disabled = false;
      renderContextScope();
      showToast(error.message || "Conversation history could not be loaded.");
      return;
    }
  }

  invalidateGeneration();
  state.contextMode = nextMode;
  clearDraftState();
  setInlineError(elements.generationError);
  elements.replyActionStatus.textContent = "";
  setView("main");
  renderContextScope();
  renderDraft();

  await saveTabState(state.activeTabId, {
    threadKey: state.context.threadKey,
    draft: "",
    rating: null,
    feedbackNote: "",
    contextMode: state.contextMode,
  });

  showToast(state.contextMode === "conversation"
    ? "Opened emails will be included"
    : "Only the selected email will be used");
}

async function resumeCurrentEmail() {
  if (!state.activeTabId) return;

  try {
    const response = await chrome.tabs.sendMessage(state.activeTabId, {
      type: "YUYUTSU_RESTORE_EMAIL_CONTEXT",
    });
    if (!response?.ok || !response.context?.isEmailOpen) {
      throw new Error("No visible email could be selected.");
    }

    await loadContextForTab(state.activeTabId, response.context);
    showToast("Current email selected");
  } catch (error) {
    showToast(error.message || "Yuyutsu could not select this email.");
  }
}

function chooseReplyStyle(button) {
  if (!state.profile || state.generating) return;

  const key = button.dataset.styleKey;
  const value = button.dataset.styleValue;
  if (!key || !value || state.profile.settings?.[key] === value) return;

  state.profile = {
    ...state.profile,
    settings: {
      ...state.profile.settings,
      [key]: value,
    },
  };
  renderReplyStyle();

  state.profileSaveQueue = state.profileSaveQueue
    .catch(() => {})
    .then(() => saveProfile(getProfileFromForm()))
    .catch(() => showToast("Reply style could not be saved."));
}

async function buildProfileFromSamples() {
  const samples = elements.writingSamples.value.trim();
  if (state.buildingProfile) return;

  if (samples.length < 200) {
    setInlineError(elements.profileError, "Paste at least 200 characters from emails you wrote.");
    return;
  }

  state.buildingProfile = true;
  const profileController = new AbortController();
  state.profileController = profileController;
  elements.buildProfileButton.disabled = true;
  elements.buildProfileButton.textContent = "Analyzing your writing…";
  setInlineError(elements.profileError);

  try {
    const availability = await getLocalAIAvailability();
    if (availability === "unavailable") {
      throw new Error("Chrome's local writing model is unavailable on this computer.");
    }

    const needsModelDownload = availability === "downloadable" || availability === "downloading";
    if (needsModelDownload) {
      setModelStatus("Downloading Chrome’s writing model…", 0);
    }

    const profileText = await buildStyleProfile({
      writingSamples: samples,
      signal: profileController.signal,
      onDownload: needsModelDownload
        ? (progress) => setModelStatus(`Downloading Chrome’s writing model… ${progress}%`, progress)
        : undefined,
      onText(text) {
        elements.styleProfile.value = text;
      },
    });

    elements.styleProfile.value = profileText;
    state.profile = await saveProfile(getProfileFromForm());
    setModelStatus();
    showToast("Writing profile created");
  } catch (error) {
    if (error?.name === "AbortError") return;
    setModelStatus();
    setInlineError(elements.profileError, error.message || "Yuyutsu could not build the profile.");
  } finally {
    state.buildingProfile = false;
    if (state.profileController === profileController) state.profileController = null;
    elements.buildProfileButton.disabled = false;
    elements.buildProfileButton.innerHTML = buildProfileButtonMarkup;
  }
}

async function saveSettings(event) {
  event.preventDefault();
  state.profile = await saveProfile(getProfileFromForm());
  setView("main");
  showToast("Writing profile and signature saved");
}

async function saveFeedback(event) {
  event.preventDefault();
  if (!state.rating) {
    setInlineError(elements.feedbackError, "Choose a rating from 1 to 5.");
    return;
  }

  state.feedbackNote = elements.feedbackNote.value.trim();
  state.profile = await recordFeedback({
    rating: state.rating,
    note: state.feedbackNote,
    draft: state.draft,
  });
  await persistCurrentTabState();
  setInlineError(elements.feedbackError);
  setView("main");
  showToast("Feedback saved for this reply");
}

async function deleteLocalData() {
  const confirmed = window.confirm("Delete your signature, writing samples, writing guide, feedback, reply style, temporary drafts, and privacy choice?");
  if (!confirmed) return;

  invalidateGeneration();
  state.profileController?.abort();
  state.profileController = null;
  await clearAllLocalData();
  state.profile = await getProfile();
  state.privacyConsented = false;
  document.body.classList.add("is-awaiting-consent");
  if (state.activeTabId) {
    chrome.tabs.sendMessage(state.activeTabId, {
      type: "YUYUTSU_PRIVACY_CONSENT_UPDATED",
      consented: false,
    }).catch(() => {});
  }
  state.contextMode = DEFAULT_CONTEXT_MODE;
  clearDraftState();
  renderProfile();
  setView("consent");
}

async function acceptPrivacyDisclosure() {
  elements.consentButton.disabled = true;
  try {
    await savePrivacyConsent();
    state.privacyConsented = true;
    document.body.classList.remove("is-awaiting-consent");
    setView("main");

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.tabs.sendMessage(tab.id, {
        type: "YUYUTSU_PRIVACY_CONSENT_UPDATED",
        consented: true,
      }).catch(() => {});
    }

    const availability = await getLocalAIAvailability();
    if (availability === "unavailable") {
      setModelStatus("Chrome’s local writing model is unavailable on this computer.");
    }
    await refreshActiveTab();
  } catch {
    showToast("Your privacy choice could not be saved.");
  } finally {
    elements.consentButton.disabled = false;
  }
}

async function minimizePanel() {
  if (!state.activeTabId || state.generating) return;

  await persistCurrentTabState();
  const response = await chrome.runtime.sendMessage({
    type: "YUYUTSU_MINIMIZE_PANEL",
    tabId: state.activeTabId,
  });
  if (!response?.ok) {
    showToast(response?.error || "The panel could not be minimized.");
  }
}

function bindEvents() {
  for (const button of elements.viewButtons) {
    button.addEventListener("click", () => setView(button.dataset.view));
  }

  elements.generateButton.addEventListener("click", createReply);
  elements.consentButton.addEventListener("click", acceptPrivacyDisclosure);
  elements.regenerateButton.addEventListener("click", createReply);
  elements.copyButton.addEventListener("click", copyReply);
  elements.cancelButton.addEventListener("click", cancelCurrentEmail);
  elements.resumeEmailButton.addEventListener("click", resumeCurrentEmail);
  elements.buildProfileButton.addEventListener("click", buildProfileFromSamples);
  elements.settingsForm.addEventListener("submit", saveSettings);
  elements.feedbackForm.addEventListener("submit", saveFeedback);
  elements.clearDataButton.addEventListener("click", deleteLocalData);
  elements.minimizeButton.addEventListener("click", minimizePanel);
  elements.messagePicker.addEventListener("change", selectMessage);
  elements.contextMode.addEventListener("change", changeContextMode);

  for (const button of elements.styleOptionButtons) {
    button.addEventListener("click", () => chooseReplyStyle(button));
  }

  for (const button of elements.ratingButtons) {
    button.addEventListener("click", () => {
      state.rating = Number(button.dataset.rating);
      setInlineError(elements.feedbackError);
      for (const peer of elements.ratingButtons) {
        peer.setAttribute("aria-pressed", String(peer === button));
      }
    });
  }

  elements.feedbackNote.addEventListener("input", () => {
    state.feedbackNote = elements.feedbackNote.value;
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "YUYUTSU_ACTIVE_TAB_CHANGED") {
      refreshActiveTab().catch(console.error);
    }

    if (message?.type === "YUYUTSU_EMAIL_CONTEXT_UPDATED" && message.tabId === state.activeTabId) {
      loadContextForTab(message.tabId, message.context).catch(console.error);
    }
  });
}

async function initialize() {
  bindEvents();
  [state.profile, state.privacyConsented] = await Promise.all([
    getProfile(),
    hasPrivacyConsent(),
  ]);
  renderProfile();

  if (!state.privacyConsented) {
    document.body.classList.add("is-awaiting-consent");
    setView("consent");
    return;
  }

  renderContext();

  const availability = await getLocalAIAvailability();
  if (availability === "unavailable") {
    setModelStatus("Chrome’s local writing model is unavailable on this computer.");
  }

  await refreshActiveTab();
}

window.addEventListener("pagehide", () => {
  state.generationController?.abort();
  state.profileController?.abort();
});

initialize().catch((error) => {
  setModelStatus(error.message || "Yuyutsu could not start.");
});
