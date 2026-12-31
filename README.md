# Stremio Showcase

A calm, picture-first look for [Stremio](https://www.stremio.com) 5 on Windows. In English and [Arabic](#بالعربية).

![The home page](pictures/home.jpg)

## Install

You need Windows and **Stremio 5** ([download it here](https://www.stremio.com/downloads)). Nothing else.

1. **[Download Showcase](https://github.com/CosmicC0der/stremio-showcase/releases/latest/download/stremio-showcase.zip)**
2. Right-click the zip and choose **Extract All**.
3. Open the new folder and double-click **Install**.
4. Open **Stremio Showcase** on your desktop and sign in. Your library and add-ons come back with your account.

Windows may say it doesn't know this file, because it isn't signed by a company. If you're fine with that, choose **More info**, then **Run anyway**. Everything it does is readable on this page.

Your normal Stremio stays as it is, with its own shortcut. Only one of the two can be open at a time.

## What's in it

- A home page built around big artwork, with a bubble menu in the middle
- Show and film pages that fill the screen, with episodes you can drag along
- **Play** continues where you stopped
- Skip intro and a next-episode card, when the timings are known
- Film series grouped together as Collections
- Cleaner subtitles, and a button that fixes subtitles that are out of sync
- Its own right-click menu, profile card and drop-down menus
- A full Arabic version that reads from right to left

![A show](pictures/show.jpg)

![A film](pictures/film.jpg)

![Discover](pictures/discover.jpg)

## بالعربية

![الصفحة الرئيسية بالعربية](pictures/arabic-home.jpg)

<div dir="rtl">

واجهة عربية كاملة من اليمين إلى اليسار، بخط يناسب التصميم.

1. **[حمّل Showcase](https://github.com/CosmicC0der/stremio-showcase/releases/latest/download/stremio-showcase.zip)**، ثم استخرج الملفات وافتح **Install**.
2. افتح **Stremio Showcase** من سطح المكتب وسجّل الدخول.
3. من الإعدادات (Settings) اختر **UI Language**، ثم **العربية**. يُعاد تحميل الصفحة تلقائيًا بالعربية.

أسماء الأفلام وأوصافها تأتي من Stremio بالإنجليزية، إلا إذا ثبّتّ إضافة تقدّمها بالعربية.

</div>

![صفحة مسلسل بالعربية](pictures/arabic-show.jpg)

**In English:** choose Settings → UI Language → العربية, and the page restarts in Arabic. Film names and descriptions stay in English unless one of your add-ons provides them in Arabic. The player keeps its left-to-right layout, with Arabic words.

## Update or remove

- **Update:** download the new version and run **Install** again. Then quit Showcase completely (right-click its icon next to the clock, then **Quit**) and open it again.
- **Remove:** close Showcase and run **Uninstall**. Normal Stremio stays.

If something breaks after a Stremio update, use the normal Stremio shortcut until there is a new version here.

## How it works

Showcase adds one folder called `showcase` next to Stremio. Its shortcut starts a small helper on your own computer (`localhost:47470`) that loads Stremio's real interface and puts this look on top. None of Stremio's program files are changed. While Showcase is open it lends Stremio's player its subtitle font, and takes it back when you close it.

There is no tracking. To do its job, the helper asks these free services for information and sends only what is listed:

| Service | What for | What is sent |
|---|---|---|
| IntroDB, TheIntroDB, AniSkip, Kitsu | Skip intro and credits | The public number of the show, and the episode |
| TMDB Collections add-on | Film series | The public number of the film or series |
| Cinemeta (Stremio's own catalog) | Searching film series | The words you search for |

Fixing subtitles happens on your own computer.

## Credits

- Film series information and pictures come from TMDB and fanart.tv, through the TMDB Collections add-on. This project is not endorsed or certified by TMDB.
- The subtitle font is made from [Inter](https://github.com/rsms/inter) and [Vazirmatn](https://github.com/rastikerdar/vazirmatn) ([licence](showcase/theme/Showcase%20Sans%20licence.txt)).
- The Arabic letters are [IBM Plex Sans Arabic](https://github.com/IBM/plex) ([licence](showcase/theme/Arabic%20font%20licence.txt)).
- Speech is recognised with [Silero VAD](https://github.com/snakers4/silero-vad) ([licence](showcase/theme/Voice%20model%20licence.txt)).

This is a fan project. It is not made or supported by Stremio, and it contains no films, shows or sources.
