# TOTP Authenticator

Browser authenticator for TOTP, HOTP and Steam Guard. Secrets stay in this browser. The website sends nothing to a server; the optional extension talks to Steam, and only to Steam, to answer trades.

[Try the demo](https://totp-authenticator-cb826.web.app)

## What it does

- Add a token by hand, from a QR image, from the camera, or by pasting an `otpauth://` link.
- Keep the algorithm, digit count, period and HOTP counter from that link.
- Accept secrets with spaces, as hex, or as base64.
- Import and export a JSON backup. Import can merge with the current list or replace it.
- Import a Steam `maFile` and a Google Authenticator transfer (`otpauth-migration://`).
- Accept or decline Steam trade confirmations (browser extension only, see below).
- Show a QR code so a standard token can be moved to another authenticator. Steam Guard has no standard QR, so the app does not invent one.
- Copy the current code, edit a token, reorder the list, and undo a deletion.
- Optional passphrase. While it is on, the saved list is encrypted. The exported backup is still plain text, and the app says so. Forgetting the passphrase means the only way back is erasing the saved tokens.
- The list locks itself after the tab has been hidden for five minutes, or from the menu.
- Search by account or issuer. A warning appears when this device's clock disagrees with the site's clock by more than a minute.

## Run it

Yarn only. Node 24 is listed in `.nvmrc`; Node 22.22 and 26 also match `package.json`.

```bash
yarn install
yarn dev
```

The dev server is [http://localhost:5173](http://localhost:5173).

```bash
yarn test
yarn typecheck
yarn lint
yarn format:check
yarn build
yarn preview
```

`yarn preview` serves the production build on port 3000.

## Steam trade confirmations

Steam does not let websites read confirmations, so this part only works when the app runs as a Chrome extension (Chrome or another Chromium browser, version 123 or later).

```bash
yarn build:extension
```

1. Open `chrome://extensions`, turn on Developer mode, choose “Load unpacked” and pick the `dist-extension` folder.
2. Click the extension icon. The app opens in a tab with its own empty list: move tokens from the website with “Export backup” and “Import backup”.
3. Import the `maFile` of the account, even if its code is already in the list. The file must contain `identity_secret`.
4. Open the menu of that token and choose “Trade confirmations”. If the file has no live sign-in, the app asks for the Steam password once. The password is not saved.

Removing the extension erases its tokens, so export a backup first. Whoever has the `maFile`, or this list without a passphrase, can confirm trades: set a passphrase. Only trades are answered here; market listings and account changes are counted and left to the Steam app.

Tokens are stored in `localStorage` under the key `totps`. Without a passphrase they are plain text, so a browser extension on this site can read them. Details are in [docs/security.md](docs/security.md). How the files are shaped is in [docs/data-formats.md](docs/data-formats.md).

## Support the project

### Donate via USDT TRC20

![USDT TRC20](https://cdn-icons-png.flaticon.com/128/825/825508.png)

**USDT TRC20 Address:** `TUw28XBfuy97smug3gDATQAFzq7St1cnaq`

### Donate via Bitcoin

![Bitcoin](https://cdn-icons-png.flaticon.com/128/5968/5968260.png)

**Bitcoin Address:** `1EtYvfSLXQ9ydA2CwY37MjMUgbU8DB5e37`

### Donate via TON

![TON](https://cdn-icons-png.flaticon.com/128/12114/12114247.png)

**TON Address:** `UQDMWU5uwi-AlWp9QyI8zgrGsThHfYIHfXDaTo7H_w19GuYW`
