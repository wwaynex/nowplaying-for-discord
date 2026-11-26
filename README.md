# NowPlaying for Discord

Show what you're listening to or watching in your Discord status — SoundCloud, YouTube, YouTube Music, Twitch, Netflix and Apple Music, with cover art, title, artist and a live progress bar.

A tiny alternative to PreMiD: the Windows part is a **25 KB** program written in C instead of a 270 MB app.

![Discord status](docs/screenshot.png)

*by wwaynex*

[Русская версия ниже ↓](#русский)

## Features

- **SoundCloud, YouTube Music, Apple Music**: "Listening to …" with cover art, title, artist and a progress bar
- **YouTube, Twitch, Netflix**: "Watching …" with the video or stream title, channel and time
- Click the title or the cover to open the track, video or stream
- Popup with switches: turn the status off, turn single services off, hide the cover, the time or the links, show the artist in the member list
- The status disappears when you pause and comes back when you play
- English, Ukrainian and Russian interface, picked automatically from your browser and Windows language
- Works in Chrome, Edge, Brave and Vivaldi (Firefox: as a temporary add-on)

<img src="docs/popup.png" width="300" alt="Extension popup">

## Install

1. Download `NowPlaying.exe` and `extension.zip` from [Releases](../../releases/latest).
2. Put `NowPlaying.exe` in a folder where it will stay (for example `C:\NowPlaying`) and run it once. A "Done!" window means it is installed. If you move the exe later, run it again.
3. Unzip `extension.zip`. Open `chrome://extensions` (or `vivaldi://extensions`, `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick the unzipped `extension` folder.
4. Click the extension icon next to the address bar. If a service says it has no access to the site, turn its switch on and allow access.
5. Open SoundCloud, YouTube or another site and play something.

You need the Discord desktop app (not Discord in the browser), with **Settings → Activity Privacy → Share your detected activities** turned on.

Windows SmartScreen may warn you because the exe is not signed: click **More info → Run anyway**.

**Firefox:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `extension/manifest.json`. Firefox removes temporary add-ons on restart.

## Build from source

```
gcc host.c -o NowPlaying.exe -O2 -s
```

Any MinGW gcc works. The Discord application IDs live in `extension/background.js` (`CLIENT_IDS`). To use your own, create an application for each service at the [Discord Developer Portal](https://discord.com/developers/applications), named after the service (`SoundCloud`, `YouTube`, …), and paste its Application ID there.

## How it works

```
Music / video tab ──> extension ──(native messaging)──> NowPlaying.exe ──(local pipe)──> Discord
```

The extension reads the player on the page once a second and sends what is playing to `NowPlaying.exe`. The browser starts the exe only while music is playing; the exe passes the status to Discord through its local IPC pipe and exits when the music stops.

## License

MIT

---

## Русский

Показывает в статусе Discord, что ты слушаешь или смотришь: SoundCloud, YouTube, YouTube Music, Twitch, Netflix и Apple Music. С обложкой, названием, исполнителем и полоской времени.

Лёгкая замена PreMiD: программа для Windows написана на C и весит **25 КБ** вместо 270 МБ.

### Что умеет

- **SoundCloud, YouTube Music, Apple Music**: «Слушает …» с обложкой, названием, исполнителем и полоской времени
- **YouTube, Twitch, Netflix**: «Смотрит …» с названием видео или стрима, каналом и временем
- Название и обложка кликабельные, по клику открывается трек, видео или стрим
- Окошко с переключателями: выключить статус целиком или отдельные сервисы, скрыть обложку, время или ссылки, показывать исполнителя в списке участников
- На паузе статус пропадает, при воспроизведении появляется снова
- Интерфейс на английском, украинском и русском, язык выбирается сам по языку браузера и Windows
- Работает в Chrome, Edge, Brave и Vivaldi (в Firefox как временное дополнение)

### Установка

1. Скачай `NowPlaying.exe` и `extension.zip` в [Releases](../../releases/latest).
2. Положи `NowPlaying.exe` в папку, где он будет лежать постоянно (например `C:\NowPlaying`), и запусти один раз. Окно «Готово!» значит, что всё установилось. Если потом переместишь exe, запусти его ещё раз.
3. Распакуй `extension.zip`. Открой `chrome://extensions` (или `vivaldi://extensions`, `edge://extensions`), включи **Режим разработчика**, нажми **Загрузить распакованное** и выбери распакованную папку `extension`.
4. Нажми на иконку расширения возле адресной строки. Если у сервиса написано, что нет доступа к сайту, включи его переключатель и разреши доступ.
5. Открой SoundCloud, YouTube или другой сайт и включи что-нибудь.

Нужен Discord для компьютера (не в браузере), и в **Настройки → Конфиденциальность активности** должен быть включён пункт **Делиться информацией о своей активности**.

Windows SmartScreen может ругаться, потому что exe не подписан: нажми **Подробнее → Выполнить в любом случае**.

**Firefox:** открой `about:debugging#/runtime/this-firefox`, нажми **Загрузить временное дополнение** и выбери `extension/manifest.json`. После перезапуска Firefox его нужно загрузить заново.

### Сборка из исходников

```
gcc host.c -o NowPlaying.exe -O2 -s
```
