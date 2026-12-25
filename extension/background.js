// The app needs a full tab: a popup closes as soon as a file dialog or another window opens.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('index.html') })
})
