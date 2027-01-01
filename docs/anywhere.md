# Use the studio anywhere

Open your studio on your phone or laptop, wherever you are. Nothing is put on the open internet, and it costs nothing.

## Turn it on

1. On the studio's computer: **Settings › Anywhere**. If Tailscale is missing, the page shows what to do, one step at a time.
2. Press **Turn on**. The first time, the address takes about a minute to get ready.
3. On your phone, install [Tailscale](https://tailscale.com/download) and sign in with the same account.
4. Press **Add a device** and point the phone's camera at the code. That is all: the phone stays signed in.

The computer has to be on. **Turn off** closes the way in at once. **Remove** puts one device out at once.

## How it works

| Part | What it does |
|---|---|
| [Tailscale](https://tailscale.com) | A private network between your own devices (WireGuard). `tailscale serve` gives the studio an `https://…ts.net` address that only that network can open |
| The door (`server/door.mjs`) | A second listener on `127.0.0.1` (the studio's port + 20). Everything from outside comes through it, and it lets in only paired devices |
| The code | 8 characters, 10 minutes, one use, closed to whoever sent 10 wrong ones. The QR code carries it after `#`, which no server or log sees |
| A device | A random 256-bit secret in a `__Host-` cookie (HTTPS only, not readable by scripts). The computer keeps only its SHA-256, in `STUDIO_HOME/anywhere.json`. 90 days without a visit end it |
| A calendar address | A paired device can make one (**Post › In my calendar**). A calendar app has no cookie, so its key stands in the address. It reads titles, networks and times, and ends with its device |
| Only at the computer | Turning it on or off, adding a device, removing another one, and connecting a channel. A lost phone cannot let anyone in |

A paired device can do what you can do in the studio, so remove a lost phone.

Good to know:

- Tailscale's free plan is for [personal, non-commercial use](https://tailscale.com/pricing), up to 6 people. For a business, look at its paid plans, or use one of the ways in [self-host.md](self-host.md#reach-it-from-another-computer).
- The address (`computer.your-network.ts.net`) is written in the public list of HTTPS certificates, as for every HTTPS site. The studio behind it stays private. Rename the computer in Tailscale first if its name says too much.
- Never put the studio's own port (4317) behind a public tunnel. Without a token the studio refuses tunnels that name themselves, but it cannot recognise a plain port forward (`ssh -R`, bare nginx).
- Browsers share cookies between the ports of one name. If you serve other programs on the same `ts.net` name, use only ones you trust.

## Ready for quantum computers

Somebody can record encrypted traffic now and open it later, once a large quantum computer exists. A post-quantum key exchange (ML-KEM, FIPS 203) prevents that. **Settings › Anywhere › Check now** connects to each service and shows what was really agreed.

| Connection | State |
|---|---|
| Your devices, inside Tailscale | Quantum-safe when both ends run [Tailscale 1.106 or newer](https://tailscale.com/changelog) |
| The studio's address (HTTPS inside Tailscale) | X25519MLKEM768 with a current browser |
| YouTube, Facebook, Pinterest, TikTok, OpenRouter | X25519MLKEM768 on 27 December 2026 |
| Bluesky, GitHub | Still X25519 on that day: their side has to change |
| Files on the computer | Hashes and secrets are 256-bit, which is enough. Sign-ins are sealed by the computer's own system |

Limits: this side needs Node 24 or newer (OpenSSL 3.5). Certificates are still signed the old way everywhere, which matters only once such a computer exists. This is protection for the key exchange, not a promise about everything.

## For programs

`GET /api/anywhere` tells whether it is on, the address and the devices. `GET /api/anywhere/connections` runs the check. The MCP tool is `anywhere` (it only reads: a person turns it on). From another computer, a program sends `Authorization: Bearer <STUDIO_API_TOKEN>` to the `ts.net` address (a token of 24 characters or more).
