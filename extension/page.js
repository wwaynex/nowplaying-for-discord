if (!window.scPresencePage) {
  window.scPresencePage = true;

  setInterval(() => {
    let track = null;
    try {
      const player = window.MusicKit && window.MusicKit.getInstance();
      const item = player && player.nowPlayingItem;
      if (item) {
        const art = (item.artwork && item.artwork.url) || '';
        track = {
          playing: !!player.isPlaying,
          title: item.title,
          artist: item.artistName,
          album: item.albumName,
          artwork: art ? art.replace('{w}', '512').replace('{h}', '512').replace('{f}', 'jpg') : null,
          url: (item.attributes && item.attributes.url) || null,
          passed: player.currentPlaybackTime,
          duration: player.currentPlaybackDuration
        };
      } else if (player) {
        track = { playing: false };
      }
    } catch (error) {
      track = null;
    }
    window.postMessage({ scPresence: 'applemusic', track }, location.origin);
  }, 1000);
}
