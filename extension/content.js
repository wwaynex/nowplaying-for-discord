(() => {
  const $ = selector => document.querySelector(selector);

  const SERVICE = (() => {
    const host = location.hostname;
    if (host === 'soundcloud.com') return 'soundcloud';
    if (host === 'music.youtube.com') return 'ytmusic';
    if (host === 'www.youtube.com' || host === 'youtube.com') return 'youtube';
    if (host === 'www.netflix.com') return 'netflix';
    if (host === 'www.twitch.tv') return 'twitch';
    if (host === 'music.apple.com') return 'applemusic';
    return null;
  })();

  let settings = mergeSettings();
  let port = null;
  let lastJson = 'null';
  let lastSent = 0;
  let start = 0;
  let appleTrack = null;
  let netflixInfo = { id: null, details: null, state: null };

  chrome.storage.local.get('settings', data => {
    settings = mergeSettings(data && data.settings);
  });

  chrome.storage.onChanged.addListener(changes => {
    if (changes.settings) {
      settings = mergeSettings(changes.settings.newValue);
      lastJson = '';
    }
  });

  window.addEventListener('message', event => {
    if (event.source === window && event.data && event.data.scPresence === 'applemusic') {
      appleTrack = event.data.track;
    }
  });

  function clean(text) {
    return (text || '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
  }

  function fit(text) {
    text = clean(text).slice(0, 128);
    return text.length < 2 ? text.padEnd(2, '⠀') : text;
  }

  function textOf(selector) {
    const element = $(selector);
    return element ? clean(element.textContent) : '';
  }

  function toSeconds(text) {
    if (!text) return 0;
    return text.trim().replace('-', '').split(':')
      .reduce((total, part) => total * 60 + (parseInt(part, 10) || 0), 0);
  }

  function splitTitle(fullTitle, uploader) {
    const parts = clean(fullTitle).split(/\s+[-–—]\s+/);
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return { artist: parts[0], title: parts.slice(1).join(' - ') };
    }
    return { artist: clean(uploader) || 'SoundCloud', title: clean(fullTitle) };
  }

  function mediaInfo() {
    const meta = navigator.mediaSession && navigator.mediaSession.metadata;
    if (!meta || !meta.title) return null;
    const artwork = [...(meta.artwork || [])]
      .map(item => ({ src: item.src, size: parseInt(item.sizes, 10) || 0 }))
      .sort((a, b) => b.size - a.size)[0];
    return {
      title: clean(meta.title),
      artist: clean(meta.artist),
      album: clean(meta.album),
      artwork: artwork ? artwork.src : null
    };
  }

  function isPlaying(media) {
    return !!media && !media.paused && !media.ended && media.readyState > 2;
  }

  const READERS = {
    soundcloud() {
      const playButton = $('.playControl');
      const titleLink = $('.playbackSoundBadge__titleLink');
      if (!playButton || !playButton.classList.contains('playing') || !titleLink) return null;

      const artistLink = $('.playbackSoundBadge__lightLink');
      const track = splitTitle(titleLink.title || titleLink.textContent,
        artistLink && (artistLink.title || artistLink.textContent));
      const artwork = $('.playbackSoundBadge span.sc-artwork');
      const cover = artwork && artwork.style.backgroundImage.match(/url\("?(.+?)"?\)/);
      const passed = toSeconds(textOf('.playbackTimeline__timePassed span:nth-child(2)'));
      const durationText = textOf('.playbackTimeline__duration span:nth-child(2)');
      let duration = toSeconds(durationText);
      if (durationText.startsWith('-')) duration += passed;

      return {
        type: 2,
        details: track.title,
        state: track.artist,
        image: cover ? cover[1].replace('t50x50', 't500x500') : null,
        imageText: 'SoundCloud',
        url: (titleLink.href || '').split('?')[0],
        passed,
        duration
      };
    },

    youtube() {
      const shorts = location.pathname.startsWith('/shorts/');
      if (location.pathname !== '/watch' && !shorts) return null;

      const video = shorts
        ? $('ytd-reel-video-renderer[is-active] video, #shorts-player video')
        : $('#movie_player video');
      if (!isPlaying(video)) return null;
      if ($('#movie_player.ad-showing')) return undefined;

      const id = shorts ? location.pathname.split('/')[2] : new URLSearchParams(location.search).get('v');
      if (!id) return null;

      const meta = mediaInfo();
      const title = (meta && meta.title) ||
        clean(document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, ''));
      const channel = (meta && meta.artist) || textOf('#owner ytd-channel-name a');
      const live = !Number.isFinite(video.duration) || !!$('.ytp-time-display.ytp-live');

      return {
        type: 3,
        details: title,
        state: channel,
        image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        imageText: 'YouTube',
        statusField: 0,
        url: shorts ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        passed: live ? null : video.currentTime,
        duration: live ? 0 : video.duration
      };
    },

    ytmusic() {
      const video = $('video');
      if (!isPlaying(video)) return null;

      const meta = mediaInfo();
      const title = (meta && meta.title) || textOf('ytmusic-player-bar .title');
      if (!title) return null;
      const artist = (meta && meta.artist) || textOf('ytmusic-player-bar .byline a');
      const id = new URLSearchParams(location.search).get('v');

      return {
        type: 2,
        details: title,
        state: artist,
        image: meta && meta.artwork,
        imageText: (meta && meta.album) || 'YouTube Music',
        url: id ? `https://music.youtube.com/watch?v=${id}` : null,
        passed: video.currentTime,
        duration: video.duration
      };
    },

    netflix() {
      const match = location.pathname.match(/^\/watch\/(\d+)/);
      const video = $('video');
      if (!match || !isPlaying(video)) return null;

      if (netflixInfo.id !== match[1]) netflixInfo = { id: match[1], details: null, state: null };
      const titleBox = $('[data-uia="video-title"]');
      if (titleBox) {
        const showTitle = titleBox.querySelector('h4');
        const show = showTitle ? clean(showTitle.textContent) : '';
        const parts = [...titleBox.querySelectorAll('span')].map(span => clean(span.textContent)).filter(Boolean);
        netflixInfo.details = show || clean(titleBox.textContent);
        netflixInfo.state = show ? parts.join(' · ') : null;
      }

      const meta = mediaInfo();
      return {
        type: 3,
        details: netflixInfo.details || (meta && meta.title) || 'Netflix',
        state: netflixInfo.state || (meta && meta.artist),
        image: meta && meta.artwork,
        imageText: 'Netflix',
        statusField: 0,
        url: `https://www.netflix.com/watch/${match[1]}`,
        passed: video.currentTime,
        duration: video.duration
      };
    },

    twitch() {
      const path = location.pathname.split('/').filter(Boolean);
      const reserved = ['directory', 'search', 'settings', 'downloads', 'subscriptions', 'inventory',
        'wallet', 'drops', 'friends', 'turbo', 'p', 'jobs', 'prime', 'store', 'messages'];
      if (!path.length || reserved.includes(path[0])) return null;

      const video = $('video');
      if (!isPlaying(video)) return null;

      const vod = path[0] === 'videos';
      const uptime = textOf('.live-time').match(/^\d+:\d{2}:\d{2}/);
      if (!vod && !uptime) return null;

      const meta = mediaInfo();
      const channel = textOf('h1.tw-title') || (meta && meta.artist) || path[0];
      const title = textOf('[data-a-target="stream-title"]') || (meta && meta.title);
      const game = textOf('[data-a-target="stream-game-link"]');
      const avatarImage = $('.channel-info-content img.tw-image-avatar');
      const avatar = (avatarImage && avatarImage.src) || (meta && meta.artwork);

      return {
        type: 3,
        details: title || channel,
        state: title ? channel : null,
        image: avatar ? avatar.replace(/\d+x\d+(?=\.\w+$)/, '300x300') : null,
        imageText: game || 'Twitch',
        statusField: 0,
        url: vod ? `https://www.twitch.tv/videos/${path[1]}` : `https://www.twitch.tv/${path[0]}`,
        passed: vod ? video.currentTime : toSeconds(uptime[0]),
        duration: vod && Number.isFinite(video.duration) ? video.duration : 0
      };
    },

    applemusic() {
      if (!appleTrack || !appleTrack.playing || !appleTrack.title) return null;
      return {
        type: 2,
        details: appleTrack.title,
        state: appleTrack.artist,
        image: appleTrack.artwork,
        imageText: appleTrack.album || 'Apple Music',
        url: appleTrack.url,
        passed: appleTrack.passed,
        duration: appleTrack.duration
      };
    }
  };

  function safeUrl(url) {
    return typeof url === 'string' && url.startsWith('https://') && url.length <= 256 ? url : null;
  }

  function build(track) {
    const activity = { type: track.type, details: fit(track.details) };
    if (clean(track.state)) activity.state = fit(track.state);

    const assets = {};
    const image = safeUrl(track.image);
    if (settings.cover && image) assets.large_image = image;
    if (track.imageText) assets.large_text = fit(track.imageText);

    const url = safeUrl(track.url);
    if (settings.links && url) {
      activity.details_url = url;
      if (assets.large_image) assets.large_url = url;
    }
    if (Object.keys(assets).length) activity.assets = assets;

    if (settings.time && Number.isFinite(track.passed) && track.passed >= 0) {
      const newStart = Date.now() - Math.floor(track.passed * 1000);
      if (Math.abs(newStart - start) > 2000) start = newStart;
      activity.timestamps = { start };
      if (Number.isFinite(track.duration) && track.duration > 0) {
        activity.timestamps.end = start + Math.round(track.duration * 1000);
      }
    }

    if (settings.artistStatus && track.statusField !== 0 && activity.state) activity.status_display_type = 1;
    return activity;
  }

  function send(message) {
    if (!port) {
      port = chrome.runtime.connect({ name: 'presence' });
      port.onDisconnect.addListener(() => {
        port = null;
        if (lastJson !== 'null') lastJson = '';
      });
    }
    port.postMessage(message);
  }

  if (SERVICE) {
    const timer = setInterval(() => {
      if (!chrome.runtime || !chrome.runtime.id) {
        clearInterval(timer);
        return;
      }

      let track = null;
      try {
        track = settings.enabled && settings.services[SERVICE] ? READERS[SERVICE]() : null;
      } catch {
        track = null;
      }
      if (track === undefined) return;

      const activity = track ? build(track) : null;
      const json = JSON.stringify(activity);
      const now = Date.now();
      if (json === lastJson && (!activity || now - lastSent < 15000)) return;

      try {
        send({ service: SERVICE, activity });
        lastJson = json;
        lastSent = now;
      } catch {
        port = null;
      }
    }, 1000);
  }
})();
