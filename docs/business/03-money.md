# §3 Money and amounts

- **Currency:** one only, the Egyptian pound (E£ / EGP). Every transaction and every account
  is in EGP, and the database rejects any other currency. If the AI reads another currency, the
  item is still saved in EGP.
- **Amounts:**
  - always positive, with two decimals;
  - direction comes from the transaction's **type** (expense or income), never from the sign;
  - the AI and the SMS intake round to two decimals;
  - an item whose amount is zero or less is dropped, never saved.
- **Comparisons that decide something are made in whole piastres (cents), not floating point**
  **(inferred)**. This covers budget thresholds, "not counted" balances and gain recognition, so
  that 999.999… never misses "reached".
- **Display:**
  - Western digits in both languages;
  - tabular figures;
  - a real minus sign;
  - income shows a leading "+" in the accent colour, while expenses show in the neutral text
    colour (never red);
  - "Hide amounts" (§11) masks every amount with dots.
- **Account balance** = opening balance + confirmed income − confirmed expenses. Both sides of a
  paired internal transfer are left out (§5).
- **Gold value** = grams × the current price per gram for that karat. **Net worth** = the sum of
  all account balances + gold value (§8).
- There are no prices, payments, discounts or refunds to customers. The app earns nothing (§1).
  "Refund" is only an income category.
