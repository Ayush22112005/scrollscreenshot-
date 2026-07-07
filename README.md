# Scroll Screenshot

A Chrome extension (Manifest V3) that captures full-length screenshots of any scrollable element or webpage — not just the visible viewport.

## How it works

1. Click the extension icon and select a scrollable area on the page.
2. The extension scrolls through the element in viewport-sized steps, capturing each segment with `chrome.tabs.captureVisibleTab`.
3. Each captured segment is cropped on a `<canvas>` to remove overlap with the previous one.
4. All segments are stitched into a single tall image and downloaded as a PNG.

## Install (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

## Tech

JavaScript, Chrome Extensions API (Manifest V3), HTML5 Canvas, CSS.
