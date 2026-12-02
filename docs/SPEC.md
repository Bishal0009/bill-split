# BillSplit spec (draft for review)

Status: ready for review. No app code until this is approved.
v1 decisions are listed in [section 6](#6-v1-decisions).

## 1. Why this app exists

When everyone lives in the house for the whole billing period, splitting a bill is easy: divide by the number of people on a calculator. BillSplit is for the hard case: **someone moves in or out during a billing period.** Then each person's share depends on how many days they lived there, and the owner needs a clear breakdown to show the people staying, the person moving out and the person moving in.

v1 does exactly that and nothing more. Everything else is in [Later phases](#7-later-phases), with the decisions already made kept there.

## 2. v1 scope

- One mobile app for iOS and Android, built from a single cross-platform codebase.
- Used by the **owner** only. Housemates don't need the app in v1; they receive the breakdown as a PDF.
- The owner lives in the house and pays a share like everyone else.
- All data stays on the owner's phone in v1.
- One household: rooms and housemates with move-in and move-out dates.
- Utility bills of any type (electricity, gas, internet, phone, and so on).
- Bill entry by upload (PDF or photo) with automatic reading of dates and amount, confirmed by the owner. Manual entry too.
- Day-by-day split, with the owner's weights or percentages, and per-bill exclusions.
- A clear breakdown of every share that the owner can share with housemates.
- Currency AUD. Every amount is shown with 2 digits after the decimal point, rounded (for example `$183.50`, never `$184`).

## 3. Screens and flow

| Screen | What it does |
|---|---|
| Household | Household name and rooms. |
| Housemates | Add, edit, remove (the owner is one of them). Name, room, move-in date, move-out date (optional), weight (default 1), who they pay together with (a group: couple, friends, siblings or the owner's own word). Past housemates are kept so older bills still work. |
| Bills | All bills, newest first. |
| Add bill | Upload a PDF, take or pick a photo, or enter manually. |
| Review bill | The bill image or PDF is sent to a cloud service to be read. Values read from it are tagged **Extracted** and highlighted. The owner confirms or corrects each one. Nothing is used until period start, period end and total are confirmed. |
| Split setup | Pre-filled from the housemates' dates. The owner can untick people who don't pay this bill, adjust weights, or enter percentages or portions (and change them for any stretch). |
| Breakdown | Each person's share with the step-by-step calculation (section 4.7). Share button creates a PDF. |

Flow: **Add bill → Review extracted values → Split setup → Breakdown → Share.**

**Sharing the breakdown:** the Share button creates a PDF and opens the phone's normal share sheet (WhatsApp, Messages, email and so on). The PDF holds the full breakdown for everyone plus the original bill, so housemates can check the numbers themselves. Nothing is hidden: transparency is a principle of the app.

**Bill reading:** the app reads bill type, provider, period start, period end, due date and total amount. Anything it can't read is left empty for the owner to fill in. The original file is kept with the bill. The split only ever uses period start, period end and total amount. Per-person usage can't be measured, so the whole bill (supply and usage charges together) is shared by days lived.

## 4. Split rules

### 4.1 Day by day

1. Daily cost = total amount ÷ number of days in the bill period (both end days included).
2. For each day, find who lived there (move-in on or before that day, and no move-out or move-out on or after that day), leaving out anyone excluded from this bill.
3. Split that day's cost among them by weight: `person's part = daily cost × person's weight ÷ sum of weights present that day`.
4. A person's share = sum of their daily parts.
5. Round to cents only at the end (section 4.6).

In practice the period breaks into segments where the same people are present, and each segment is split among those people. That's how the breakdown shows it.

### 4.2 Weights, percentages and portions

- **Weights**: default 1 per person, so everyone present on a day pays the same for that day. A couple counts as 2 people in the calculation. The owner can change a person's weight, or set a weight per room.
- **Percentages or portions, per stretch**: the bill period is split into stretches where the same people are present. Each stretch gets its own percentages (must total 100%) or portions (for example 2:1:1), applied only to that stretch's cost.
  - **Default**: the owner enters one set of percentages for the bill. For each stretch the app pre-fills them scaled among the people present, so the stretch is fully covered.
  - **Override**: the owner can change the percentages for any stretch. Other stretches keep their own values.
  - The breakdown always says which split was used in each stretch, and whether it was the default or changed by the owner.

**Example.** Bill $900.00 for 90 days ($10.00 a day). Alex and Sam live there the whole time. Jo arrives on day 61. The owner enters Alex 40%, Sam 40%, Jo 20%.

Default (pre-filled):

| Stretch | Present | Stretch cost | Split used | Each pays |
|---|---|---|---|---|
| Days 1 to 60 | Alex, Sam | 60 × $10.00 = $600.00 | 50% : 50% (40 : 40 scaled up, default) | Alex $300.00, Sam $300.00 |
| Days 61 to 90 | Alex, Sam, Jo | 30 × $10.00 = $300.00 | 40% : 40% : 20% (default) | Alex $120.00, Sam $120.00, Jo $60.00 |

Totals: Alex $420.00, Sam $420.00, Jo $60.00 = $900.00.

Owner changes days 1 to 60 to Alex 60%, Sam 40%:

| Stretch | Present | Stretch cost | Split used | Each pays |
|---|---|---|---|---|
| Days 1 to 60 | Alex, Sam | $600.00 | 60% : 40% (changed by owner) | Alex $360.00, Sam $240.00 |
| Days 61 to 90 | Alex, Sam, Jo | $300.00 | 40% : 40% : 20% (default) | Alex $120.00, Sam $120.00, Jo $60.00 |

Totals: Alex $480.00, Sam $360.00, Jo $60.00 = $900.00.

With an equal split and no percentages, the same steps give Alex $400.00, Sam $400.00, Jo $100.00.

### 4.3 Excluding someone from a bill

The owner can exclude a person from a specific bill, for example someone who doesn't use the internet. They are left out of every day of that bill, as if they didn't live there for it. Example: 5 people live there the whole period, the internet bill is $100.00 and one person is excluded, so the other 4 pay $25.00 each.

### 4.4 Empty rooms

The split is about **people, not rooms**. Each day's cost is shared only by the people living there that day. A room with nobody in it adds nobody and no weight, so an empty room's days are simply shared by those present. If the owner is the only person living there on some days, the owner pays those days. (Decided by Bishal, 2 Dec 2026; this replaces the earlier "owner pays" and "assign manually" options for vacant days.)

### 4.5 Worked example (real case, illustrative numbers)

3-bedroom flat, 5 people. Quarterly electricity bill, **1 Jan to 31 Mar 2026 (90 days), $900.00**. The amount is made up for the example.

| Room | People | Dates |
|---|---|---|
| Room 1 | Couple: A and B | whole period |
| Room 2 | Couple: C and D | whole period |
| Room 3 | E | 1 Jan to 9 Feb (40 days) |
| Room 3 | vacant | 10 Feb to 16 Feb (7 days) |
| Room 3 | F | 17 Feb to 31 Mar (43 days) |

Daily cost = $900.00 ÷ 90 = **$10.00 per day**.

**Couples as 2 people; the empty room's 7 days are shared by the 4 people present:**

| Days | People present | Each pays per day |
|---|---|---|
| 1 Jan to 9 Feb (40) | A, B, C, D, E | $10.00 ÷ 5 = $2.00 |
| 10 Feb to 16 Feb (7) | A, B, C, D | $10.00 ÷ 4 = $2.50 |
| 17 Feb to 31 Mar (43) | A, B, C, D, F | $10.00 ÷ 5 = $2.00 |

| Person | Calculation | Share |
|---|---|---|
| A, B, C, D (each) | 40 × $2.00 + 7 × $2.50 + 43 × $2.00 | $183.50 |
| E | 40 × $2.00 | $80.00 |
| F | 43 × $2.00 | $86.00 |
| **Total** | 4 × $183.50 + $80.00 + $86.00 | **$900.00** |

**As shown on the breakdown PDF** (couples grouped, section 4.7):

| Who | Calculation | Amount to pay |
|---|---|---|
| A and B (couple) | $183.50 + $183.50 | $367.00 |
| C and D (couple) | $183.50 + $183.50 | $367.00 |
| E | 40 × $2.00 | $80.00 |
| F | 43 × $2.00 | $86.00 |
| **Total** | | **$900.00** |

### 4.6 Rounding

Work in exact amounts and round each share to the nearest cent at the end. If the rounded shares don't add up to the bill total, the leftover cent(s) go to the share(s) that lost the most in rounding, so shares always add up to the bill exactly. The breakdown says when this happened.

### 4.7 The breakdown

Every share comes with an explanation in plain words, built from the same numbers the app used. For F in the first case:

> Electricity, 1 Jan to 31 Mar 2026 (90 days), $900.00.
> Daily cost: $900.00 ÷ 90 days = $10.00.
> You lived here 43 of those days (17 Feb to 31 Mar). On each of those days the cost was split between 5 people: $10.00 ÷ 5 = $2.00.
> Your share: 43 × $2.00 = **$86.00**.

The breakdown shows every person's days and share, the segment table, the total, and the bill itself.

**Couples (and other groups) are shown as one amount.** Since 2026-12-02 any group of 2 or more people who pay together (couple, friends, siblings, or the owner's own word) works the same way, labelled with its relation, e.g. "Deepa and Ichyaa (friends)". The calculation is always done per person (a couple counts as 2 people). On the breakdown and the PDF, the two partners appear as one line, "A and B (couple)", with one amount to pay: the sum of their two shares. Their individual amounts are not shown separately. Singles appear as before. Rounding (section 4.6) is applied to the amounts as shown, so the couple's amount and everyone else's still add up to the bill exactly.

## 5. Data (v1)

```
Household   id, name, currency = "AUD"
Room        id, household_id, name, weight (optional)
Housemate   id, household_id, name, room_id, move_in, move_out (optional), weight (default 1),
            group_id, relation (optional: people who pay together)
Bill        id, household_id, type, provider, period_start, period_end, due_date,
            total_amount, source (upload | manual), file (optional)
BillField   bill_id, field, extracted_value, confirmed_value, confirmed (bool)
Split       bill_id, method (weights | percentages | portions),
            values (per person, bill default), stretch_overrides (per stretch: values),
            excluded (housemate ids)
Share       bill_id, housemate_id (or owner), days, amount (AUD, 2 dp), explanation
```

## 6. v1 decisions

1. **Framework**: React Native with Expo (TypeScript), one codebase for iOS and Android. Chosen because it has mature tools for local storage, PDF creation and the share sheet.
2. **Storage**: all data stays on the owner's phone (local database). No accounts or cloud backup in v1.
3. **Owner**: lives there and is split like any other housemate.
4. **Empty rooms**: no special handling. Each day is shared by the people living there that day (section 4.4).
5. **Room weights**: a room's weight is split equally between the people in that room.
6. **Exclusions**: in v1, per bill (section 4.3).
7. **Rounding**: as in section 4.6.
8. **Bill reading**: bill images and PDFs go to a cloud service to be read; the owner confirms every value. Which service is chosen during the build.
9. **Sharing**: the breakdown is shared as a PDF. Before sharing, the owner can pick who it is for; their amounts are highlighted, and everyone else's are still shown.
10. **Paid ticks** (added 2026-12-02): the owner can tick each person's (or group's) share of a bill as paid. A "Who owes me" screen shows what each still owes across all bills. The owner's own share is left out. Paid or not paid only: partial payments and reminders stay in phase 2. From the Owed screen the owner can share a statement PDF for a person or group: a summary of their bills (unpaid, or all) with the total to pay, then each bill's breakdown highlighted for them, plus any original PDF bills.

## 7. Later phases

These are agreed or discussed but not in v1. Decisions already made are kept.

**Phase 2: housemate accounts and payments**
- Housemates log in and see the full calculation of every bill they are part of, plus the bill itself.
- Room rent is stored per room and hidden from housemates by default; the owner can turn on "Show room rent to housemates".
- Payment tracking: partial payments (v1 has paid or not paid only, owner's view). Only the owner sees others' payment status; housemates see only their own.
- The owner gets reminders for money not yet received.
- People who have left: the owner sends the amount outside the app and marks it received in the app. If they use the app in another household with the same account, they see one private card, "You owe $X.XX to your previous household", with the breakdown. Nothing else from the old household, and the new owner never sees it. Once marked received, the old household is closed for them.
- More split options: couple counted as 1 unit per calculation, owner paying a fixed share.

**Phase 3: household chat**
- One group chat per household and private one-to-one messages.
- Someone who joins sees only messages sent after they joined.
- The owner can never read private messages between housemates; there is no option for it.
- Photos and files allowed. People can edit and delete their own messages.
- Someone who leaves loses all access to that household's chat and messages. Disputes are handled by the owner.

**Questions to settle before those phases**: couple-as-1-unit billing, whether room rent is split or only stored, who records payments, housemate reminders, payment methods (bank details or PayID), invites, more than one household, GST display, owner in private chats, chat notifications, smaller group chats.
