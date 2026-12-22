# VaultDesk — Telegram Mini App & Bot

A 4-page Telegram Mini App (**Deal**, **My Wallets**, **Leaders**, **Profile**) paired with a **grammY** Telegram bot launcher.

## Features
- **Telegram Bot Launcher (`/start`)**: Sends the welcome banner (`server/assets/welcome-banner.jpg`) with inline WebApp buttons opening each Mini App page directly:
  - `📦 Open Deal` → `?page=deal`
  - `💳 My Wallets` → `?page=wallets`
  - `🏆 Leaders` → `?page=leaders`
  - `👤 Profile` → `?page=profile`
- **Deal Page**: Perforated pitch-black obsidian ticket layout with side notch cutouts, dashed divider, animated rubber status stamp (`COMPLETED` / `IN ESCROW` / `CANCELLED`), glossy gold star badge, escrow flow diagram, deal switcher chips, and a **New Sandbox Deal** sheet.
- **My Wallets Page**: **Stacked 3D card deck** with drag/swipe physics, tilt, specular sheen, horizontal auto-scrolling currency pill strip (`STARS`, `TON`, `USDT`, `KZT`, `BTC`, `ETH`, `USD`, `EUR`, `INR`, `JPY`, `TRY`, `UAH`), pagination dots, keyboard arrow support, and **Top Up / Withdraw / Payout Details** sheets.
- **Leaders Page**: Timeframe switcher (`All Time` / `Month` / `Week`), glowing Top 3 gold/silver/bronze podium with animated crown & count-up Stars sent, staggered ranked list with progress bars and trend badges, and pinned `Your position` summary card.
- **Profile Page**: **3D flipping membership card** with 6 metallic card skins, live `Transactions` history sheet, working `EN` / `HI` / `RU` language switcher, `Balances` with `Hide Zero` toggle, `Deal Statistics`, and `Exchange Rates` with sparklines.
- **Pitch-Black Obsidian + White Canvas Themes**: Light mode switches the outer background & headings to crisp gallery white while every main card, sheet, and floating nav bar stays glossy pitch-black obsidian.

## Quick Start (Local Browser Preview)

```powershell
# 1. Copy environment template
Copy-Item .env.example .env

# 2. Install dependencies (if not already installed)
npm run install:all

# 3. Build frontend + backend
npm run build

# 4. Run the unified server (API + Mini App + optional Bot)
npm run start
```

Open directly in your browser:
- Deal: `http://localhost:3000/?page=deal`
- Wallets: `http://localhost:3000/?page=wallets`
- Profile: `http://localhost:3000/?page=profile`

## Connect to Telegram

1. Create a bot with `@BotFather` and copy the token into `.env` as `BOT_TOKEN=...`.
2. Expose port `3000` over HTTPS (for example with `cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000`).
3. Set `MINI_APP_URL=https://your-tunnel-url` in `.env`.
4. (Optional) To change the displayed name or use a custom `.mp4`/`.png` welcome banner:
   ```env
   BRAND_NAME=YourAppName
   WELCOME_MEDIA_PATH=C:\path\to\your-banner.mp4
   ```
5. Restart with `npm run start` and send `/start` to your bot in Telegram.

> **Security Note**: Set `ALLOW_DEV_PREVIEW=false` when deploying publicly so all API routes strictly enforce Telegram `initData` HMAC-SHA256 verification.
