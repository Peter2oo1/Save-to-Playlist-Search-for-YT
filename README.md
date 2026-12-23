# <img src="icons/icon.svg" width="36" height="36" alt="" align="top"> Save to Playlist Search for YT

A Firefox extension that adds a search box to YouTube's "Save to..." panel, so you can find
the right playlist by typing instead of scrolling.

![Before and after: the "Save to..." panel with the new search box](docs/before-after.svg)

## Features

- Filters your playlists by name as you type, ignoring upper and lower case.
- The search box is focused as soon as the panel opens, so you can start typing straight away.
- **Enter** picks the playlist when exactly one matches.
- **Esc** clears the search. Press it again to close the panel.
- The panel can open taller, so more playlists are visible before you search.
- Follows YouTube's light and dark themes.

## Privacy

The extension collects no data and makes no network requests. It only runs on `www.youtube.com`.

## Install

Requires Firefox 142 or later on desktop.

The extension has been submitted to Mozilla's add-on store and is waiting to be published.
Until then, the packages on the [Releases](../../releases) page are **not signed by Mozilla**,
so regular Firefox can only load them temporarily:

1. Download the `.xpi` file from the latest release. If Firefox offers to install it, right-click
   the link and choose **Save Link As...** instead.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and pick the file.
4. Reload any open YouTube tabs.

Firefox removes temporary add-ons when it restarts.

If the search box doesn't appear, open `about:addons`, select the extension, and check under
**Permissions** that access to youtube.com is allowed.

## Build from source

There is no build step and there are no dependencies. To run the code directly, load
`manifest.json` with **Load Temporary Add-on...** as above. To make a package:

```sh
mkdir -p releases
zip -r releases/yt-playlist-search_v1.0.9.xpi manifest.json content.js content.css icons
```

## How it works

A single content script watches for the "Save to..." panel, adds the search box above the
playlist list and hides the rows that don't match. It relies on YouTube's page structure,
so a YouTube redesign can break it. If that happens, please open an issue.

## Licence

[MIT](LICENSE)

This is an independent project and is not affiliated with or endorsed by YouTube or Google.
