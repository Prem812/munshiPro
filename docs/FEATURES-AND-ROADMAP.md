# Billing aur Smart Inventory: kya hai, kya baaki hai

23 Dec 2026. Test ek mock (nakli) API par hua hai. Asli backend abhi repo me nahi hai.

## Is update me juda

**Billing**
- A4 GST tax invoice (HSN summary, place of supply, amount in words) aur thermal bill. Settings ki theme ab lagti hai.
- Estimate (bill banaye bina), WhatsApp par bhejne ka link.
- GSTIN ki jaanch, GSTIN se state apne aap.
- Barcode/SKU scan pehle device ke product data me dhoondhta hai, isliye internet jaane par bhi chalta hai.
- Hold kiye bill page refresh ke baad bhi rehte hain.
- Expire maal bill me nahi jaata.
- Maalik cart me rate badal sakta hai. Nuksan ho to chetavni. Employee ko ye nahi dikhta.
- Shortcuts: F2 search, F4 scan, F8 hold, F9 bill.

**Smart Inventory** (`/smart-inventory`, sirf ADMIN)
- Bikri ke hisaab se kya aur kitna mangana hai, seedha order list me.
- Fansa hua maal, overstock, ABC, expiry ka nuksan, GST check, stock ginti, Excel export.

**Product form**
- GST slab 0, 0.25, 3, 5, 18, 40. Purane 12 aur 28 chinhit.
- GST samet price likhne par base price apne aap. MRP, expiry, batch, supplier ke din.

## Hisaab kaise hota hai
- Roz ki bikri = 60% pichhle 30 din + 40% poore 90 din ka average.
- Reorder level = roz ki bikri x supplier ke din + safety stock (Min Qty se kam nahi).
- 60 din se na bika maal mangane ko nahi kehta. Khatam ho chuke ya naye item par ye rule nahi lagta.

## Seemayein
- Expiry/batch har product par ek hi hai, `additionalInfo` me save hota hai.
- Dukaan ka pata sirf usi device par save hota hai.
- Billing `limit=500` product laati hai.
- Discount abhi GST ke baad ghatta hai.
- GST rate aur bill format apne CA se confirm karein.

## Aage kya jodna hai

**Pehle (backend ke saath)**
1. Offline bill ki idempotency key aur asli bill date (bina iske timeout par bill do baar ban sakta hai)
2. Discount GST se pehle, aur bill round-off
3. Ek bill me cash + UPI + udhaar
4. Batch wise stock aur FEFO (pehle expire, pehle bike)
5. Credit note / debit note apne number series ke saath
6. Server par rate, discount aur permission ki jaanch
7. Dukaan ka pata profile me
8. Server side product search (500 se zyada item)

**Phir**
9. Estimate save karna aur bill me badalna, delivery challan
10. Party wise rate list
11. Purchase bill se stock aur price update
12. Serial/IMEI, size/colour variant
13. WhatsApp API se bill aur udhaar reminder
14. E-invoice aur e-way bill
15. Multi-godown transfer, auto backup

**Security**
- `xlsx` 0.18.5 package me jaani hui kamzoriyan hain, badalna hai.
- Maintenance OTP server par banna chahiye.
