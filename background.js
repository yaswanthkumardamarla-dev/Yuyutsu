const GMAIL_URL = /^https:\/\/mail\.google\.com\//;

async function setPanelBehavior() {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}

async function configureTab(tabId, url = "") {
  if (!tabId) return;

  await chrome.sidePanel.setOptions({
    tabId,
    path: "sidepanel.html",
    enabled: GMAIL_URL.test(url),
  });
}

async function sendToTab(tabId, message) {
  try {
    await chrome.tabs.sendMessage(tabId, message);
    return true;
  } catch {
    // Gmail may still be loading or the content script may not be available yet.
    return false;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  setPanelBehavior().catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  setPanelBehavior().catch(console.error);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "complete") {
    configureTab(tabId, tab.url || changeInfo.url || "").catch(console.error);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId, windowId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await configureTab(tabId, tab.url || "");
    chrome.runtime.sendMessage({
      type: "YUYUTSU_ACTIVE_TAB_CHANGED",
      tabId,
      windowId,
    }).catch(() => {});
  } catch (error) {
    console.error(error);
  }
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    sendToTab(tab.id, { type: "YUYUTSU_HIDE_LAUNCHER" });
  }
});

chrome.sidePanel.onOpened.addListener(({ tabId }) => {
  if (tabId) {
    sendToTab(tabId, { type: "YUYUTSU_HIDE_LAUNCHER" });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "YUYUTSU_EMAIL_CONTEXT" && sender.tab?.id) {
    chrome.runtime.sendMessage({
      type: "YUYUTSU_EMAIL_CONTEXT_UPDATED",
      tabId: sender.tab.id,
      context: message.context,
    }).catch(() => {});
    return false;
  }

  if (message?.type === "YUYUTSU_OPEN_PANEL" && sender.tab?.id) {
    const tabId = sender.tab.id;
    let openPromise;

    try {
      // Chrome only permits sidePanel.open() during the transient user
      // activation from the launcher click. It must be the first API call;
      // awaiting setOptions() here consumes that activation.
      openPromise = chrome.sidePanel.open({ tabId });
    } catch (error) {
      sendResponse({ ok: false, error: error.message });
      return false;
    }

    openPromise
      .then(async () => {
        await sendToTab(tabId, { type: "YUYUTSU_HIDE_LAUNCHER" });
        sendResponse({ ok: true });
      })
      .catch((error) => {
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  if (message?.type === "YUYUTSU_MINIMIZE_PANEL") {
    (async () => {
      const tabId = Number(message.tabId);
      try {
        if (!Number.isInteger(tabId)) {
          throw new Error("The active Gmail tab could not be identified.");
        }

        const tab = await chrome.tabs.get(tabId);
        if (!GMAIL_URL.test(tab.url || "")) {
          throw new Error("Yuyutsu can only be minimized from a Gmail tab.");
        }

        const launcherReady = await sendToTab(tabId, { type: "YUYUTSU_SHOW_LAUNCHER" });
        if (!launcherReady) {
          throw new Error("The Gmail restore button could not be prepared.");
        }

        // The panel is configured per tab, so close that exact panel scope.
        await chrome.sidePanel.close({ tabId });
        sendResponse({ ok: true });
      } catch (error) {
        if (Number.isInteger(tabId)) {
          await sendToTab(tabId, { type: "YUYUTSU_HIDE_LAUNCHER" });
        }
        sendResponse({ ok: false, error: error.message });
      }
    })();
    return true;
  }

  return false;
});

setPanelBehavior().catch(console.error);
