# Billing aur Smart Inventory: kya hai, kya baaki hai

23 Dec 2026. Asli backend, asli PostgreSQL aur browser ke saath test hua.

## Roadmap ke sabhi point

| # | Feature | Kahan |
|---|---|---|
| 1 | Offline bill do baar nahi banta, asli date rehti hai | Billing |
| 2 | Discount GST se pehle, round-off | Billing; round-off Settings > Invoice Setup |
| 3 | Cash + UPI + card + udhaar ek bill me | Billing > Payment mode |
| 4 | Batch wise stock, pehle expire pehle bike | Purchases, Stock Movements, Smart Inventory |
| 5 | Credit note / debit note apne number ke saath | Billing > Return, Purchases > bill |
| 6 | Rate, discount, permission server par | Staff & Salary > Employee |
| 7 | Dukaan ka pata profile me | Settings > Invoice Setup |
| 8 | Server par product search | Billing |
| 9 | Quotation aur challan, bill me badalna | Quotation / Challan |
| 10 | Party wise rate | Customers > Special rate |
| 11 | Purchase bill se stock aur daam | Purchases |
| 12 | Serial/IMEI, size/colour | Inventory |
| 13 | WhatsApp API se bill, udhaar reminder | Settings > Integrations, Udhaar Khata |
| 14 | E-invoice, e-way bill, GSTR-1 ki portal JSON | E-Invoice, GST Returns |
| 15 | Godown transfer, raat ka auto backup | Multi-Store, `BACKUP_DIR` |
| + | Saal ka hisaab (ITR), composition, rack, face/fingerprint login | [Jaanch report](AUDIT-2026-12-23.md) |

Security: `xlsx` badla (`@e965/xlsx` 0.20.3, SheetJS ka doosre ne publish kiya hua version), maintenance OTP server par.

## Hardware dukaan ke liye (24 Dec 2026)

Box + piece do unit, bhada/loading/cutting, site aur gaadi number, brand par chhoot, udhaar limit aur tareekh, brand ka rate ek saath badalna, hardware HSN sujhav. Poora: [HARDWARE.md](HARDWARE.md).

## Seemayein

- GST filing aur IRN **seedha** nahi hota, GSP ka paid account chahiye. App JSON deti hai, portal par upload karein, IRN wapas daalein.
- 0% GST wala maal GSTR-1 me "nil rated" jaata hai. Agar aapka maal "exempt" ya "non-GST" hai to portal par badlein.
- Tambaku/pan masala par MRP wala GST (rule 31D), reverse charge, TDS/TCS, PF/ESI nahi hai.
- WhatsApp API ko Meta se approved template chahiye. Bina iske button WhatsApp kholta hai, bhejna aapko hota hai.
- Offline bill me server ka number baad me milta hai; tab tak SYNC-PENDING chhapta hai.
- Do dukaan ek hi mobile wale customer ko login dein to dono ka khata ek hi login me dikhta hai.
- Backend ek hi instance par chalana hai.
- GST rate aur bill format apne CA se confirm karein.

## Smart inventory ka hisaab

- Roz ki bikri = 60% pichhle 30 din + 40% poore 90 din ka average.
- Reorder level = roz ki bikri x supplier ke din + safety stock (Min Qty se kam nahi).
- 60 din se na bika maal mangane ko nahi kehta. Khatam ho chuke ya naye item par ye rule nahi lagta.

## Aage

- GSP account lekar seedha IRN, e-way bill aur filing.
- GSTR-2B se purchase ka milan.
- Purane system se data import (product Excel se abhi bhi aate hain; purane bill nahi).
