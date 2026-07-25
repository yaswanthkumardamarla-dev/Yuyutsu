(() => {
  function getConversationWindowIndexes(messageCount, activeIndex, maximum = 5) {
    const count = Number(messageCount);
    const selected = Number(activeIndex);
    const limit = Math.max(1, Number(maximum) || 5);

    if (!Number.isInteger(count) || count <= 0) return [];
    if (!Number.isInteger(selected) || selected < 0 || selected >= count) return [];

    const windowSize = Math.min(limit, count);
    const maximumStart = Math.max(0, count - windowSize);
    const windowStart = Math.max(0, Math.min(selected - Math.floor(windowSize / 2), maximumStart));

    return Array.from({ length: windowSize }, (_, offset) => windowStart + offset);
  }

  globalThis.YuyutsuGmailContext = Object.freeze({
    getConversationWindowIndexes,
  });
})();
