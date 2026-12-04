# TOTP Authenticator

Browser authenticator for TOTP, HOTP and Steam Guard. Secrets stay in this browser. Nothing is sent to a server.

[Try the demo](https://totp-authenticator-cb826.web.app)

## What it does

- Add a token by hand, from a QR image, from the camera, or by pasting an `otpauth://` link.
- Keep the algorithm, digit count, period and HOTP counter from that link.
- Accept secrets with spaces, as hex, or as base64.
- Import and export a JSON backup. Import can merge with the current list or replace it.
- Import a Steam `maFile` and a Google Authenticator transfer (`otpauth-migration://`).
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
