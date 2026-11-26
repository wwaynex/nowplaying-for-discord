var SERVICES = [
  { id: 'soundcloud', name: 'SoundCloud', site: 'https://soundcloud.com/*' },
  { id: 'youtube', name: 'YouTube', site: 'https://www.youtube.com/*' },
  { id: 'ytmusic', name: 'YouTube Music', site: 'https://music.youtube.com/*' },
  { id: 'netflix', name: 'Netflix', site: 'https://www.netflix.com/*' },
  { id: 'twitch', name: 'Twitch', site: 'https://www.twitch.tv/*' },
  { id: 'applemusic', name: 'Apple Music', site: 'https://music.apple.com/*' }
];

var DEFAULT_SETTINGS = {
  version: 2,
  enabled: true,
  services: Object.fromEntries(SERVICES.map(service => [service.id, true])),
  cover: true,
  time: true,
  links: true,
  artistStatus: true
};

function mergeSettings(saved) {
  saved = { ...(saved || {}) };
  if ((saved.version || 1) < 2) saved.artistStatus = true;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    version: DEFAULT_SETTINGS.version,
    services: { ...DEFAULT_SETTINGS.services, ...(saved.services || {}) }
  };
}
