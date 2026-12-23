# Try it yourself

Follow this once from top to bottom. It takes about 30 minutes and covers one full day in the restaurant.

## Before you start

1. Start the app with `npm run local` (see [README.md](README.md)).
2. Open the inbox at http://localhost:8025. Every email the app sends arrives here. Nothing is sent to real people.
3. Use a separate browser window for each person, so all can be signed in together: a normal window for the cashier, a private window for the waiter, and another browser or profile for the admin.

| Person | Email |
|---|---|
| Admin | admin@demo.test |
| Cashier | cashier@demo.test |
| Waiter | waiter@demo.test, waiter2@demo.test |

Everything in the demo is made up and marked DEMO.

**Signing in:** open http://localhost:5173, type the email, choose **Send code**, then read the 6 digits in the inbox. A code works once, for 5 minutes. You can ask for a new one after 60 seconds, up to 5 an hour.

## 1. Waiter, before opening

| Do this | You should see |
|---|---|
| Sign in as the waiter | Home only. No Menu, Order History, Statistics or Staff |
| Look at the top of Home | "The day is not open." No button to open it |
| Type `/statistics` after the address | "You cannot open this page" |

## 2. Cashier opens the day

| Do this | You should see |
|---|---|
| Sign in as the cashier | Home, Order History, Statistics, Business Day |
| Choose **Open today**, then confirm | "The day is open". The waiter's window changes too, without a refresh |

## 3. Waiter takes an order

Make this window narrow, like a phone.

| Do this | You should see |
|---|---|
| Open table T03, then **Take an order** | The menu with a search box |
| Add Demo Chicken Dum Biryani, choose **Full** and **Raita**. Add Demo Butter Naan twice | **View cart** at the bottom. The cart shows ₹570 |
| Choose **Send order to T03** | "Order AHW-T03-… sent". On the cashier's screen T03 turns Occupied within 2 seconds, showing ₹599 with GST |
| Choose **Print slip** on that order | A slip that says "Order slip, not a bill" |
| Look for a way to change or cancel the sent food | There is none for a waiter |

**Weak signal:** open T05, add Demo Palak Dal, turn the Wi-Fi off in the browser's developer tools (Network > Offline), and try to send. The app says the connection dropped and keeps the cart. Go online and send. The order arrives once.

**Left behind:** add a dish for T05, refresh the page, open the cart. It says the order was never sent and asks you to keep or clear it.

## 4. Cashier merges, corrects and bills

| Do this | You should see |
|---|---|
| **Merge tables**, choose T05 and T06, confirm | Both show T05+T06 and share one order |
| Open T06, cancel one dish without a reason | It asks for a reason |
| Give a reason | The dish stays, crossed out, with your name and the reason |
| Open T03, choose **Generate bill**, and leave it open. As the waiter, add Demo Curd Rice to T03 | The cashier's screen says the order changed. The bill cannot be made until you choose **I checked it** |
| Generate the bill | ₹735.00, with CGST ₹17.50 and SGST ₹17.50. T03 is free again |
| **Print bill**, then **Print a duplicate** | The second one says DUPLICATE |
| Bill T06 as well | One bill for both tables. Both are free |

The app takes no payments, so there is no "Paid" button. That is intended.

## 5. Cashier fixes a wrong bill

| Do this | You should see |
|---|---|
| In Order History, search `T03` and open the bill | The full bill with its orders, people and times |
| **Void bill**, **Issue a corrected bill**, take off the Curd Rice, give a reason, confirm | The old bill says Void and keeps its number. The new one is ₹599.00 and says which bill it replaces |
| Look in the inbox | The admin got an email about the void |

## 6. Admin

| Do this | You should see |
|---|---|
| **Menu**: hide Demo Butter Naan with its switch, then refresh the guest menu | The dish is gone for guests. Turn it on again |
| **Menu**: add a dish with a photo and two sizes | It shows on the guest menu |
| Change the price of a dish that was already billed | The old bill does not change |
| **Menu > Import**: choose a CSV file | Every change and problem is listed first. Nothing is saved until you confirm |
| **Staff Management**: invite someone with an address ending in `@demo.test` | The invite is in the inbox, and that person can sign in |
| Deactivate that person while they are signed in | Their next click takes them out |
| Try to deactivate yourself as the only admin | It is refused |
| **Settings**: look at the tax settings and QR code | The DEMO values, and a QR code for the guest menu |
| Switch outlet at the top | The second outlet has its own tables and bills |

## 7. Guest

| Do this | You should see |
|---|---|
| Open http://localhost:5173/m/demo-ahvanam in a narrow window | The menu, without signing in |
| Choose **తెలుగు** | Telugu names. Dishes without one, such as Demo Palak Dal, stay in English |

## 8. Close the day

| Do this | You should see |
|---|---|
| Cashier: try to close while a table is occupied | It is refused and says how many tables are still open |
| Bill or release them, then **Close the day** | Closed. Only an admin can reopen it |
| Admin: open **Statistics**, choose **Day** | Billed sales equal the total of the bills that are not void |
| Look in the inbox | The daily summary, with the same total |
| Admin: **Business Day > Reopen the day** | It asks for a reason. The first closing time stays on record |

## 9. Look and feel

Try the moon button for the evening theme, and make the window narrow on every page. Nothing should need sideways scrolling.

## If something is wrong

Write down who you were signed in as, what you did, what you expected and what you saw. If the message has a reference number, include it.
