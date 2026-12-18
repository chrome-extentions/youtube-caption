// Create context menu items
async function setupContextMenus() {
  chrome.contextMenus.create({
    id: "support",
    title: "❤️ Support",
    contexts: ["action"]
  });

  chrome.contextMenus.create({
    id: "issues",
    title: "🤔 Issues and Suggestions",
    contexts: ["action"]
  });

  chrome.contextMenus.create({
    id: "github",
    title: "🌐 GitHub",
    parentId: "issues",
    contexts: ["action"]
  });

  chrome.contextMenus.create({
    id: "reportIssue",
    title: "🐛 Report Issue",
    parentId: "issues",
    contexts: ["action"]
  });
}

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  switch (info.menuItemId) {
    case "github":
      chrome.tabs.create({
        url: "https://github.com/datpmt/youtube-caption"
      });
      break;
    case "reportIssue":
      chrome.tabs.create({
        url: "https://github.com/datpmt/youtube-caption/issues"
      });
      break;
  }
});

// Handle extension button click
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.url?.includes('youtube.com/watch')) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(tab.id, { action: 'openPip' });
  } catch (error) {
    // Content script is missing (extension reloaded, or the watch page was reached via SPA navigation)
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['captions.js', 'pip-ui.js', 'content.js']
    });
    await chrome.tabs.sendMessage(tab.id, { action: 'openPip' });
  }
});

chrome.runtime.onInstalled.addListener(async (details) => {
  setupContextMenus();
});

chrome.webRequest.onSendHeaders.addListener(
  function(details) {
    if (details.url.includes("timedtext") && details.url.includes("pot=")) {
      const url = new URL(details.url);
      // A PO token only works for the video it was issued for (an ad's token gets empty captions)
      const poToken = url.searchParams.get("pot");
      const videoId = url.searchParams.get("v");
      chrome.tabs.sendMessage(details.tabId, { type: "POT_FOUND", poToken, videoId }).catch(() => {
        // No content script in this tab yet
      });
    }
  },
  {urls: ["*://*.youtube.com/*"]},
  ["requestHeaders"]
);

// Caption tracks in the player's own response, read in the page's world (content scripts can't call the player).
// The player's response follows SPA navigation, unlike the HTML of the first page loaded.
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type !== 'GET_PLAYER_CAPTIONS' || !sender.tab?.id) {
    return;
  }
  chrome.scripting.executeScript({
    target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
    world: 'MAIN',
    func: () => {
      const response = document.getElementById('movie_player')?.getPlayerResponse?.();
      return {
        videoId: response?.videoDetails?.videoId || '',
        captionTracks: response?.captions?.playerCaptionsTracklistRenderer?.captionTracks || []
      };
    }
  })
    .then(([result]) => sendResponse(result?.result || null))
    .catch(error => {
      console.warn('Could not read caption tracks from the player:', error);
      sendResponse(null);
    });
  return true; // sendResponse is called asynchronously
});
