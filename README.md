# BillSplit

BillSplit works out each person's share of a household bill when someone moves in or out during the billing period. Each day's cost is shared by the people who lived there that day, and the owner gets a clear breakdown to share with housemates as a PDF.

The full v1 spec is in [docs/SPEC.md](docs/SPEC.md).

## What v1 does

- One household: rooms and housemates with move-in and move-out dates, weights and couples. The owner is one of the housemates.
- Bills of any type, added by uploading a PDF, taking or choosing a photo, or typing them in.
- Bill reading: the bill file is sent to Anthropic's Claude API, which reads the type, provider, period, due date and total. Read values are marked **Extracted** and the owner confirms or corrects each one.
- The split: day by day, by weight, or by percentages or portions per stretch (default scaled among the people present, owner can change any stretch). Per-bill exclusions. Couples shown as one combined amount. Rounding to the cent so shares add up to the bill exactly. AUD with 2 decimals.
- A breakdown with a plain-words explanation of every share, shared as a PDF (with the original bill attached) through the phone's share sheet.
- All data stays on the phone (local SQLite database). No accounts.

## Run it on your phone

You need [Node.js](https://nodejs.org) 20 or newer on your computer and the **Expo Go** app on your phone (App Store or Google Play).

```bash
git clone https://github.com/Bishal0009/bill-split.git
cd bill-split
npm install
npx expo start
```

A QR code appears in the terminal. On iPhone, scan it with the Camera app; on Android, scan it from inside Expo Go. The phone and computer must be on the same Wi-Fi (if they can't connect, try `npx expo start --tunnel`).

To read bills automatically, open **Settings** in the app and paste an Anthropic API key (from [console.anthropic.com](https://console.anthropic.com)). The key is stored in the phone's secure storage. Without a key, bills can still be entered by hand. Each bill read is one Claude API request, billed to that key.

## Develop

```bash
npm test           # unit tests for the split calculation (spec worked examples)
npm run typecheck  # TypeScript
```

The calculation lives in `src/core/` as plain TypeScript with exact fractions, so it is easy to test. Screens are in `src/app/` (Expo Router), storage in `src/state/`, bill reading and the PDF in `src/services/`.
