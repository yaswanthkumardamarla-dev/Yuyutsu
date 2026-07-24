export const DEFAULT_CONTEXT_MODE = "selected";

export function normalizeContextMode(value) {
  return value === "conversation" ? "conversation" : DEFAULT_CONTEXT_MODE;
}

export function getContextModeHint(context, mode = DEFAULT_CONTEXT_MODE) {
  const contextMode = normalizeContextMode(mode);
  const emailNumber = context?.selectedMessageNumber || 0;
  const emailCount = context?.messageCount || 0;
  const included = Array.isArray(context?.conversationEmailNumbers)
    ? context.conversationEmailNumbers
    : [];

  if (contextMode !== "conversation" || !emailNumber) {
    return emailNumber
      ? "Replying only to email " + emailNumber + " of " + emailCount + "."
      : "Only the selected email will be used.";
  }

  const first = included.at(0);
  const last = included.at(-1);
  if (included.length === emailCount && first === 1 && last === emailCount) {
    return "Using all " + emailCount + " opened emails.";
  }
  if (first && last) {
    return "Using opened emails " + first + "–" + last + " (five closest to your selection).";
  }
  return "Opened email history is not ready yet.";
}

export function getReplyContext(context, mode = DEFAULT_CONTEXT_MODE) {
  const contextMode = normalizeContextMode(mode);
  const selectedBody = context?.selectedBody || context?.body || "";
  const conversationBody = context?.conversationBody || selectedBody;

  return {
    ...context,
    body: contextMode === "conversation" ? conversationBody : selectedBody,
    contextMode,
  };
}
