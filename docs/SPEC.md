# BillSplit spec (draft for review)

Status: draft. No app code until this is reviewed.
Anything marked **Proposed** is a suggestion that needs your OK. Anything unclear is listed in [Open questions for v1](#6-open-questions-for-v1).

## 1. Why this app exists

When everyone lives in the house for the whole billing period, splitting a bill is easy: divide by the number of people on a calculator. BillSplit is for the hard case: **someone moves in or out during a billing period.** Then each person's share depends on how many days they lived there, and the owner needs a clear breakdown to show the people staying, the person moving out and the person moving in.

v1 does exactly that and nothing more. Everything else is in [Later phases](#7-later-phases), with the decisions already made kept there.

## 2. v1 scope

- One mobile app for iOS and Android, built from a single cross-platform codebase.
- Used by the **owner** only. Housemates don't need the app in v1; they receive the breakdown.
- One household: rooms and housemates with move-in and move-out dates.
- Utility bills of any type (electricity, gas, internet, phone, and so on).
- Bill entry by upload (PDF or photo) with automatic reading of dates and amount, confirmed by the owner. Manual entry too.
- Day-by-day split, with the owner's weights or percentages and the owner's choice for vacant days.
- A clear breakdown of every share that the owner can share with housemates.
- Currency AUD. Every amount is shown with 2 digits after the decimal point, rounded (for example `$183.50`, never `$184`).

## 3. Screens and flow

| Screen | What it does |
|---|---|
| Household | Household name and rooms. |
| Housemates | Add, edit, remove. Name, room, move-in date, move-out date (optional), weight (default 1). Past housemates are kept so older bills still work. |
| Bills | All bills, newest first. |
| Add bill | Upload a PDF, take or pick a photo, or enter manually. |
| Review bill | Values read from the bill are tagged **Extracted** and highlighted. The owner confirms or corrects each one. Nothing is used until period start, period end and total are confirmed. |
| Split setup | Pre-filled from the housemates' dates. The owner can adjust weights or enter percentages or portions, and choose how vacant days are handled. |
| Breakdown | Each person's share with the step-by-step calculation (section 4.6). Share button sends it to housemates. |

Flow: **Add bill → Review extracted values → Split setup → Breakdown → Share.**

**Sharing the breakdown (Proposed):** the Share button uses the phone's normal share sheet (WhatsApp, Messages, email and so on). It sends the full breakdown for everyone plus the original bill file, so housemates can check the numbers themselves. Nothing is hidden: transparency is a principle of the app.

**Bill reading:** the app reads bill type, provider, period start, period end, due date and total amount. Anything it can't read is left empty for the owner to fill in. The original file is kept with the bill. The split only ever uses period start, period end and total amount. Per-person usage can't be measured, so the whole bill (supply and usage charges together) is shared by days lived.

## 4. Split rules

### 4.1 Day by day

1. Daily cost = total amount ÷ number of days in the bill period (both end days included).
2. For each day, find who lived there (move-in on or before that day, and no move-out or move-out on or after that day).
3. Split that day's cost among them by weight: `person's part = daily cost × person's weight ÷ sum of weights present that day`.
4. A person's share = sum of their daily parts.
5. Round to cents only at the end (section 4.5).

In practice the period breaks into segments where the same people are present, and each segment is split among those people. That's how the breakdown shows it.

### 4.2 Weights, percentages and portions

- **Weights**: default 1 per person, so everyone present on a day pays the same for that day. A couple counts as 2 people. The owner can change a person's weight, or set a weight per room.
- **Percentages or portions**: the owner can enter percentages (must total 100%) or portions (for example 2:1:1). These are always adjusted by days lived, never applied flat across the whole period. Within each segment the cost is split among the people present in proportion to their percentages, scaled up so the segment is fully covered.

**Example.** Bill $900.00 for 90 days ($10.00 a day). Alex and Sam live there the whole time. Jo arrives on day 61. Percentages: Alex 40%, Sam 40%, Jo 20%.

| Segment | Present | Segment cost | Split | Each pays |
|---|---|---|---|---|
| Days 1 to 60 | Alex, Sam | 60 × $10.00 = $600.00 | 40 : 40, so 50% each | Alex $300.00, Sam $300.00 |
| Days 61 to 90 | Alex, Sam, Jo | 30 × $10.00 = $300.00 | 40% : 40% : 20% | Alex $120.00, Sam $120.00, Jo $60.00 |

Totals: Alex $420.00, Sam $420.00, Jo $60.00 = $900.00. With an equal split instead, the same steps give Alex $400.00, Sam $400.00, Jo $100.00.

### 4.3 Vacant days

A vacant day is a day when a room has nobody in it. The owner chooses for each bill:

- **A. Shared by those present** (default): that day's cost is split only among the people living there that day.
- **B. Owner pays**: the vacant room's part of the day is charged to the owner.
- **C. Assign manually**: the owner picks who pays the vacant part.

### 4.4 Worked example (real case, illustrative numbers)

3-bedroom flat, 5 people. Quarterly electricity bill, **1 Jan to 31 Mar 2026 (90 days), $900.00**. The amount is made up for the example.

| Room | People | Dates |
|---|---|---|
| Room 1 | Couple: A and B | whole period |
| Room 2 | Couple: C and D | whole period |
| Room 3 | E | 1 Jan to 9 Feb (40 days) |
| Room 3 | vacant | 10 Feb to 16 Feb (7 days) |
| Room 3 | F | 17 Feb to 31 Mar (43 days) |

Daily cost = $900.00 ÷ 90 = **$10.00 per day**.

**Couples as 2 people, vacant days shared by those present (A):**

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

**Same bill, vacant days paid by owner (B):** the 7 vacant days cost 7 × $2.00 = $14.00 for the owner. A, B, C, D each pay 40 × $2.00 + 7 × $2.00 + 43 × $2.00 = $180.00. E $80.00, F $86.00, owner $14.00. Total $900.00.

### 4.5 Rounding (Proposed)

Work in exact amounts and round each share to the nearest cent at the end. If the rounded shares don't add up to the bill total, the leftover cent(s) go to the share(s) that lost the most in rounding, so shares always add up to the bill exactly. The breakdown says when this happened.

### 4.6 The breakdown

Every share comes with an explanation in plain words, built from the same numbers the app used. For F in the first case:

> Electricity, 1 Jan to 31 Mar 2026 (90 days), $900.00.
> Daily cost: $900.00 ÷ 90 days = $10.00.
> You lived here 43 of those days (17 Feb to 31 Mar). On each of those days the cost was split between 5 people: $10.00 ÷ 5 = $2.00.
> Your share: 43 × $2.00 = **$86.00**.

The breakdown shows every person's days and share, the segment table, the total, and the bill itself.

## 5. Data (v1)

```
Household   id, name, currency = "AUD"
Room        id, household_id, name, weight (optional)
Housemate   id, household_id, name, room_id, move_in, move_out (optional), weight (default 1)
Bill        id, household_id, type, provider, period_start, period_end, due_date,
            total_amount, source (upload | manual), file (optional)
BillField   bill_id, field, extracted_value, confirmed_value, confirmed (bool)
Split       bill_id, method (weights | percentages | portions),
            values (per person), vacant_handling (A | B | C), vacant_assignee (for C)
Share       bill_id, housemate_id (or owner), days, amount (AUD, 2 dp), explanation
```

## 6. Open questions for v1

1. **Tech stack and storage**: any preference for the framework (for example React Native or Flutter)? In v1 only the owner uses the app; is it fine to keep the data on the phone only, or should it be backed up to an account?
2. **Do you live there?** Should the owner be one of the people the bill is split among, or only pay when vacant days are set to "Owner pays"?
3. **Vacant days**: are A, B and C (section 4.3) the right choices, with A as the default?
4. **Room weights**: when a room has a weight, is it split equally between the people in that room?
5. **Rounding**: OK with the approach in 4.5?
6. **Bill reading**: is it OK to send bill images to a cloud service to read them, or must that happen on the phone?
7. **Sharing**: is the share-sheet approach in section 3 what you want (image, PDF or text)?

## 7. Later phases

These are agreed or discussed but not in v1. Decisions already made are kept.

**Phase 2: housemate accounts and payments**
- Housemates log in and see the full calculation of every bill they are part of, plus the bill itself.
- Room rent is stored per room and hidden from housemates by default; the owner can turn on "Show room rent to housemates".
- Payment tracking: each share is unpaid, partial or paid. Only the owner sees others' payment status; housemates see only their own.
- The owner gets reminders for money not yet received.
- People who have left: the owner sends the amount outside the app and marks it received in the app. If they use the app in another household with the same account, they see one private card, "You owe $X.XX to your previous household", with the breakdown. Nothing else from the old household, and the new owner never sees it. Once marked received, the old household is closed for them.
- More split options: couple counted as 1 unit per calculation, excluding someone from a bill, owner paying a fixed share.

**Phase 3: household chat**
- One group chat per household and private one-to-one messages.
- Someone who joins sees only messages sent after they joined.
- The owner can never read private messages between housemates; there is no option for it.
- Photos and files allowed. People can edit and delete their own messages.
- Someone who leaves loses all access to that household's chat and messages. Disputes are handled by the owner.

**Questions to settle before those phases**: couple-as-1-unit billing, whether room rent is split or only stored, who records payments, housemate reminders, payment methods (bank details or PayID), invites, more than one household, GST display, owner in private chats, chat notifications, smaller group chats.
