const HOST = 'com.scpresence.host';

const CLIENT_IDS = {
  soundcloud: '1575638121297608779',
  youtube: '1575643929687236698',
  ytmusic: '1575644099019542568',
  netflix: '1575644169303756912',
  twitch: '1575644357229281340',
  applemusic: '1575644434828361809'
};

const SITES = [
  'https://soundcloud.com/*',
  'https://www.youtube.com/*',
  'https://music.youtube.com/*',
  'https://www.netflix.com/*',
  'https://www.twitch.tv/*',
  'https://music.apple.com/*'
];

let host = null;
let owner = null;
const latest = new Map();

function stopHost() {
  if (host) host.disconnect();
  host = null;
}

function connectHost() {
  if (!host) {
    host = chrome.runtime.connectNative(HOST);
    host.onDisconnect.addListener(() => {
      if (chrome.runtime.lastError) console.warn(chrome.runtime.lastError.message);
      host = null;
    });
  }
  return host;
}

function trackKey(message) {
  const activity = message.activity;
  if (!activity || !CLIENT_IDS[message.service]) return null;
  return `${message.service}|${activity.details}|${activity.state || ''}`;
}

function newestPort() {
  let best = null;
  for (const [port, entry] of latest) {
    if (entry.key && (!best || entry.since > latest.get(best).since)) best = port;
  }
  return best;
}

function sendOwner() {
  if (!owner) {
    stopHost();
    return;
  }
  const entry = latest.get(owner);
  connectHost().postMessage({ c: CLIENT_IDS[entry.service], a: entry.activity });
}

function update(fromPort) {
  const best = newestPort();
  if (best !== owner) {
    owner = best;
    sendOwner();
  } else if (fromPort && fromPort === owner) {
    sendOwner();
  }
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'presence') return;

  port.onMessage.addListener(message => {
    const previous = latest.get(port);
    const key = trackKey(message);
    const since = key && previous && previous.key === key ? previous.since : Date.now();
    latest.set(port, { service: message.service, activity: message.activity, key, since });
    update(port);
  });

  port.onDisconnect.addListener(() => {
    latest.delete(port);
    update(null);
  });
});

async function injectIntoOpenTabs(sites) {
  try {
    const tabs = await chrome.tabs.query({ url: sites });
    for (const tab of tabs) {
      chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['settings.js', 'content.js'] })
        .catch(() => {});
      if (tab.url && tab.url.startsWith('https://music.apple.com/')) {
        chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'], world: 'MAIN' })
          .catch(() => {});
      }
    }
  } catch (error) {
    console.warn(error);
  }
}

chrome.runtime.onInstalled.addListener(() => injectIntoOpenTabs(SITES));

chrome.permissions.onAdded.addListener(permissions => {
  const sites = (permissions.origins || []).filter(site => SITES.includes(site));
  if (sites.length) injectIntoOpenTabs(sites);
});
