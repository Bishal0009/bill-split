# BillSplit spec (draft for review)

Status: draft. No app code until this is reviewed.
Anything marked **Proposed** is a suggestion that needs your OK. Anything unclear is listed in [Open questions](#9-open-questions).

## 1. Scope

- One mobile app for iOS and Android, built from a single cross-platform codebase.
- Two roles:
  - **Owner**: sets up the household, adds bills, chooses how each bill is split, tracks payments.
  - **Housemate**: logs in, sees what they owe, and can check it against the full calculation and the original bill.
- One household per owner profile (a house, flat or apartment).
- Bills are utility bills of any type (electricity, gas, internet, phone, and so on).
- Currency is AUD. Every amount is shown with 2 digits after the decimal point, rounded (for example `$183.50`, never `$184`).

## 2. Screens and flows

### Owner

| Screen | What it does |
|---|---|
| Sign up / log in | Create the owner account. |
| Household setup | Household name, rooms. Optional room rent per room. |
| Housemates | Add, edit, remove. Name, room, move-in date, move-out date (optional), weight, couple link. Invite to log in. |
| Bills list | All bills, newest first, with status (draft, shared, partly paid, settled). |
| Add bill | Choose: upload PDF, take or pick a photo, or enter manually. |
| Review bill | Extracted fields shown with an "Extracted" tag. Owner edits or confirms each field. Nothing is used until confirmed. |
| Split setup | Pick who is included, split method, couple counting, vacant-day handling, weights. Defaults are pre-filled. |
| Split preview | Each person's share plus the step-by-step calculation. Owner can go back and change rules. Then publish. |
| Bill detail | Shares, payment status per person, calculation, original bill file. |
| Payments | Money not yet received, grouped by person. Record full or partial payment. |
| Chat | Household group chat and private messages (section 8). |
| Settings | Room rent visibility toggle, reminder settings. |

Main owner flow: **Add bill → Review extracted fields → Split setup → Split preview → Publish → Track payments.**

### Housemate

| Screen | What it does |
|---|---|
| Accept invite / log in | Join the household the owner invited them to. |
| My shares | Their own shares only, with paid, partly paid or unpaid status. |
| Chat | Household group chat and private messages (section 8). |
| Bill detail | Their amount, the full calculation for the bill (everyone's days and shares), and the original bill file so they can verify it themselves. |

Transparency is a principle: nothing about how a bill was split is hidden. The only thing hidden by default is room rent (see section 5).

## 3. Data model

```
Household     id, name, owner_id, currency = "AUD", room_rent_visible (default false)
Room          id, household_id, name, rent (optional, AUD), weight (optional)
Housemate     id, household_id, user_id (after invite accepted), name, room_id,
              move_in (date), move_out (date, optional), weight (default 1),
              couple_id (optional, links two housemates)
Bill          id, household_id, type (electricity | gas | internet | phone | other),
              provider, period_start, period_end, due_date, total_amount,
              type_fields (see below), source (upload | manual), file (optional),
              status (draft | shared | partly_paid | settled)
ExtractedField  bill_id, field_name, extracted_value, confirmed_value,
                confirmed (bool), confirmed_by, confirmed_at
SplitRule     bill_id, method (by_days | equal | percentages | portions),
              couple_mode (two_people | one_unit), use_room_weights (bool),
              excluded_ids [housemate], vacant_handling (see 4.4),
              owner_pays (amount or percent, optional), custom_values (per person)
Share         bill_id, housemate_id (or owner), days_counted, amount (AUD, 2 dp),
              explanation (text and numbers shown to users)
Payment       share_id, amount, paid_on, recorded_by, note
              -> Share status: unpaid | partial | paid (derived from payments)
Reminder      share_id, next_send_at, sent_count
Conversation  id, household_id, kind (group | private), created_at
Member        conversation_id, user_id, joined_at, left_at (optional)
Message       id, conversation_id, sender_id, sent_at, body, attachments (photos, files),
              edited_at (optional), deleted (bool)
```

The **bill period** is `period_start` to `period_end`, both days included.

**Type-specific fields (Proposed starting list, for reference only):**
- Electricity and gas: account number, meter reads.
- Internet: plan name.
- Phone: number, plan name.

The split always uses only `period_start`, `period_end` and `total_amount`. Per-person usage can't be measured, so there is no usage-based splitting: the whole bill (supply and usage charges together) is shared by days lived.

## 4. Split rules

### 4.1 Day-by-day proration (default)

1. Daily cost = total amount ÷ number of days in the bill period. The whole bill is treated the same way; there is no split by who used more.
2. For each day, find who lived there (move-in ≤ day, and no move-out or move-out ≥ day), minus anyone excluded.
3. Split that day's cost among them by weight: `person's part = daily cost × person weight ÷ sum of weights present that day`.
4. A person's share = sum of their daily parts.
5. Round each share to cents only at the end.

### 4.2 Couples

- Default: a couple counts as **2 people** (weight 1 each).
- The owner can switch a couple to **1 unit** for a given calculation. The unit gets one weight and one share.

### 4.3 Weights, exclusions, owner share, fixed splits

- **Weights**: the owner sets a weight per person or per room (default 1). Used in step 3 above.
- **Exclusions**: an excluded person gets weight 0 for that bill only.
- **Owner pays a share**: the owner can take a fixed amount or percentage first. The rest is split by the chosen method.
- **Percentages / portions**: the owner can enter percentages (must total 100%) or portions (for example 2:1:1). These are always adjusted by days lived, never applied flat across the whole period:
  1. Split the bill period into segments where the same people are present.
  2. Each segment's cost = daily cost × days in the segment.
  3. Within a segment, split its cost among the people present, in proportion to their percentages or portions. Someone not present in a segment pays nothing for it, and the others' percentages are scaled up so the segment is fully covered.

  **Example.** Bill $900.00 for 90 days ($10.00 a day). Alex and Sam live there the whole time. Jo arrives on day 61. Percentages: Alex 40%, Sam 40%, Jo 20%.

  | Segment | Present | Segment cost | Split | Each pays |
  |---|---|---|---|---|
  | Days 1 to 60 | Alex, Sam | 60 × $10.00 = $600.00 | 40 : 40, so 50% each | Alex $300.00, Sam $300.00 |
  | Days 61 to 90 | Alex, Sam, Jo | 30 × $10.00 = $300.00 | 40% : 40% : 20% | Alex $120.00, Sam $120.00, Jo $60.00 |

  Totals: Alex $420.00, Sam $420.00, Jo $60.00 = $900.00. With an equal split instead, the same steps give Alex $400.00, Sam $400.00, Jo $100.00.

### 4.4 Vacant days

A vacant day is a day when a room or bed has nobody in it. The owner chooses for each bill:

- **A. Shared by those present** (default): that day's cost is split only among the people living there that day.
- **B. Owner pays**: the vacant person's part of the day is charged to the owner.
- **C. Assign manually**: the owner picks who pays the vacant part.

### 4.5 Rounding (Proposed)

Work in exact amounts, round each share to the nearest cent at the end. If the rounded shares don't add up to the bill total, the leftover cent(s) go to the share(s) with the largest dropped fraction, so shares always add up to the bill exactly. The explanation says when this happened.

### 4.6 Worked example (real case, illustrative numbers)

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

**Same bill, couples as 1 unit, vacant days shared (A):**

| Days | Units present | Each unit pays per day |
|---|---|---|
| 1 Jan to 9 Feb (40) | AB, CD, E | $10.00 ÷ 3 = $3.3333… |
| 10 Feb to 16 Feb (7) | AB, CD | $10.00 ÷ 2 = $5.00 |
| 17 Feb to 31 Mar (43) | AB, CD, F | $10.00 ÷ 3 = $3.3333… |

| Unit | Calculation | Share |
|---|---|---|
| AB, CD (each) | 83 × $3.3333… + 7 × $5.00 = $311.6667 | $311.67 |
| E | 40 × $3.3333… = $133.3333 | $133.33 |
| F | 43 × $3.3333… = $143.3333 | $143.33 |
| **Total** | | **$900.00** |

### 4.7 Showing the calculation

Every share comes with an explanation in plain words, built from the same numbers the app used. For F in the first case:

> Electricity, 1 Jan to 31 Mar 2026 (90 days), $900.00.
> Daily cost: $900.00 ÷ 90 days = $10.00.
> You lived here 43 of those days (17 Feb to 31 Mar). On each of those days the cost was split between 5 people: $10.00 ÷ 5 = $2.00.
> Your share: 43 × $2.00 = **$86.00**.

Everyone in the bill (owner and housemates) sees the full breakdown for all people, plus the original bill file, so anyone can check the numbers themselves.

## 5. Privacy

- The app is built for fairness and trust, not to hide anything. Housemates see the full calculation of every bill they are part of and the uploaded bill itself.
- Room rent is the one exception: hidden from housemates by default. The owner can turn on "Show room rent to housemates" in Settings.
- Housemates only see bills they are part of, and only in their own household.
- Payment status is visible to the owner only. Housemates see their own status, never whether others have paid.

## 6. Bill upload and extraction

- Inputs: PDF, photo from camera, image from gallery, or manual entry.
- The app automatically reads: bill type, provider, period start, period end, due date, total amount, plus type-specific fields where it can.
- Every value read automatically is tagged **Extracted** and highlighted until the owner confirms or corrects it. A bill can't be split until the period dates and total are confirmed.
- If a field can't be read, it is left empty and marked for manual entry.
- The original file is kept with the bill. Housemates in the bill can open it to check the numbers.
- Manual entry uses the same form with no Extracted tags.

## 7. Payment tracking and reminders

- Each share is **unpaid**, **partial** or **paid**, based on the payments recorded against it.
- The owner records a payment with amount and date. Several partial payments add up until the share is paid.
- The owner sees "money not yet received" per person and in total.
- The owner gets reminders for shares not fully paid.
- **People who have left**: a bill for their stay can arrive after they move out. Their share is still calculated in the app as usual, but they no longer have access, so the owner sends them the amount outside the app (for example by message or email). The share stays on the owner's list as "money not yet received" until the owner marks it received (full or partial), the same as any other share.
- **People who have left but use the app in another household** (same account): instead of only hearing about it outside the app, they see one private balance card, "You owe $X.XX to your previous household", with that bill's breakdown. Nothing else from the old household: no chat, no history, no other bills. The new household's owner never sees this card. The old owner marks the amount received, and after that the old household is closed for them for good.

## 8. Chat

- **Household group chat**: one group per household with the owner and all current housemates, for bills or any other household matter.
- **Private messages**: one-to-one conversations between people in the household.
- **Fresh start for newcomers**: someone who joins sees only messages sent after they joined, in the group and in any conversation. Earlier history is never shown to them. A message is visible to a member only if it was sent at or after their `joined_at`.
- **Private means private**: the owner cannot read private messages between housemates. There is no option for it.
- **Photos and files**: messages can include photos and files, not only text.
- **Edit and delete**: people can edit or delete their own messages.
- **Leaving**: when someone leaves, they lose all access to that household's chat and messages, and to their previous stay. If they are later invited to another household, they start completely fresh there with no link to the old one.
- **Disputes**: handled by the household owner.

## 9. Open questions

1. **Tech stack**: any preference for the cross-platform framework (for example React Native or Flutter) and where data is stored? Not decided.
2. **Couple as 1 unit**: how is the unit's share billed: to one person, or split between the two? Who records their payment?
3. **Is the owner a housemate?** Does the owner live there and take part in splits like everyone else, or only when "owner pays a share" is set?
4. **Vacant-day options**: are A, B and C (section 4.4) the right choices? Should the default be A?
5. **Weights by room**: when a room has a weight, how is it divided between people in that room (equally, or by person weight)?
6. **Room rent**: is rent itself split or tracked in the app, or is it stored only for reference?
7. **Payments by housemates**: can a housemate mark their own share as paid (owner confirms), or does only the owner record payments?
8. **Reminders**: do housemates also get reminders? How often, and starting when (due date, or days after sharing)?
9. **Payment method**: just record "paid", or support bank transfer details / PayID for convenience?
10. **Rounding leftover cents**: OK with the approach in 4.5?
11. **Extraction privacy**: is it OK to send bill images to a cloud service for reading, or must it happen on the phone?
12. **Invites**: how should housemates be invited (link, email, phone number)?
13. **More than one household**: can one owner manage several homes, or is it strictly one?
14. **Bill types**: is the type-specific field list in section 3 right? Any others (water, council)?
15. **GST**: should GST on the bill be shown separately, or just the total?
16. **Owner in private chats**: can housemates message the owner privately, and can the owner message each housemate privately?
17. **Chat notifications**: push notifications for new messages, with mute options?
18. **Group chats beyond the household**: only one household group, or can people make smaller groups (for example one room)?
