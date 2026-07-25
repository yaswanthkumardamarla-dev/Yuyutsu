import { normalizeContextMode } from "./context-scope.js";

export const DEFAULT_SETTINGS = Object.freeze({
  relationship: "Colleague",
  tone: "Friendly",
  length: "Normal",
});

export const DEFAULT_SIGNATURE = Object.freeze({
  enabled: false,
  content: "",
});

export const PRIVACY_CONSENT_KEY = "yuyutsuPrivacyConsent";
export const PRIVACY_CONSENT_VERSION = "2026-08-01";

const PROFILE_KEY = "yuyutsuProfile";
const TAB_STATE_PREFIX = "yuyutsuTab:";
const SETTING_VALUES = Object.freeze({
  relationship: new Set(["Colleague", "Recruiter", "Client", "Professor", "Friend"]),
  tone: new Set(["Friendly", "Professional", "Warm", "Direct", "Firm"]),
  length: new Set(["Short", "Normal", "Detailed"]),
});

function createDefaultProfile() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    signature: { ...DEFAULT_SIGNATURE },
    writingSamples: "",
    styleProfile: "",
    preferredExamples: [],
    avoidanceNotes: [],
    updatedAt: null,
  };
}

function normalizeSignature(signature = {}) {
  return {
    enabled: Boolean(signature.enabled),
    content: String(signature.content || "").trim().slice(0, 2_000),
  };
}

export function normalizeSettings(settings = {}) {
  return Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) => [
    key,
    SETTING_VALUES[key].has(settings[key]) ? settings[key] : fallback,
  ]));
}

export async function hasPrivacyConsent() {
  const result = await chrome.storage.local.get(PRIVACY_CONSENT_KEY);
  return result[PRIVACY_CONSENT_KEY]?.version === PRIVACY_CONSENT_VERSION;
}

export async function savePrivacyConsent() {
  await chrome.storage.local.set({
    [PRIVACY_CONSENT_KEY]: {
      version: PRIVACY_CONSENT_VERSION,
      acceptedAt: Date.now(),
    },
  });
}

export async function getProfile() {
  const result = await chrome.storage.local.get(PROFILE_KEY);
  const stored = result[PROFILE_KEY] || {};
  const defaults = createDefaultProfile();

  const profile = {
    ...defaults,
    ...stored,
    settings: normalizeSettings(stored.settings),
    signature: normalizeSignature(stored.signature),
    preferredExamples: Array.isArray(stored.preferredExamples) ? stored.preferredExamples : [],
    avoidanceNotes: Array.isArray(stored.avoidanceNotes) ? stored.avoidanceNotes : [],
  };

  if (Object.prototype.hasOwnProperty.call(stored.signature || {}, "name")) {
    await chrome.storage.local.set({ [PROFILE_KEY]: profile });
  }

  return profile;
}

export async function saveProfile(profile) {
  const normalized = {
    ...createDefaultProfile(),
    ...profile,
    settings: normalizeSettings(profile.settings),
    signature: normalizeSignature(profile.signature),
    preferredExamples: (profile.preferredExamples || []).slice(-8),
    avoidanceNotes: (profile.avoidanceNotes || []).slice(-12),
    updatedAt: Date.now(),
  };

  await chrome.storage.local.set({ [PROFILE_KEY]: normalized });
  return normalized;
}

export async function recordFeedback({ rating, note, draft }) {
  const profile = await getProfile();
  const cleanNote = String(note || "").trim().slice(0, 500);
  const cleanDraft = String(draft || "").trim().slice(0, 2_500);

  if (rating >= 4 && cleanDraft) {
    profile.preferredExamples.push(cleanDraft);
    profile.preferredExamples = [...new Set(profile.preferredExamples)].slice(-8);
  }

  if (rating <= 2 && cleanNote) {
    profile.avoidanceNotes.push(cleanNote);
    profile.avoidanceNotes = [...new Set(profile.avoidanceNotes)].slice(-12);
  }

  return saveProfile(profile);
}

export async function getTabState(tabId) {
  if (!tabId) return null;
  const key = `${TAB_STATE_PREFIX}${tabId}`;
  const result = await chrome.storage.session.get(key);
  return result[key] || null;
}

export async function saveTabState(tabId, state) {
  if (!tabId) return;
  const key = `${TAB_STATE_PREFIX}${tabId}`;
  await chrome.storage.session.set({
    [key]: {
      threadKey: state.threadKey || "",
      draft: state.draft || "",
      rating: state.rating || null,
      feedbackNote: state.feedbackNote || "",
      contextMode: normalizeContextMode(state.contextMode),
      updatedAt: Date.now(),
    },
  });
}

export async function clearTabState(tabId) {
  if (!tabId) return;
  await chrome.storage.session.remove(`${TAB_STATE_PREFIX}${tabId}`);
}

export async function clearAllLocalData() {
  await Promise.all([
    chrome.storage.local.remove([PROFILE_KEY, PRIVACY_CONSENT_KEY]),
    chrome.storage.session.clear(),
  ]);
}
