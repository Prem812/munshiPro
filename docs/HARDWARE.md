# Hardware dukaan me munshiPro lagana

Dekhne ke liye demo: `npm run db:seed -- --demo` (live server par nahi chalta), phir login **9999999998 / demo1234**.

## Pehle din

1. **Settings > Profile**: firm ka naam, pata, GSTIN, GST scheme.
2. **Inventory > Export** se khaali ya chhoti list nikaalein, Excel me maal bharein, phir **Import**. Hardware ke khaane:

   | Khaana | Matlab | Misaal |
   |---|---|---|
   | Unit | Chhota unit. Stock isi me gina jata hai | PCS, FT, KG, MTR |
   | Bada Unit | Jisme maal aata hai ya poora bikta hai | BOX, LENGTH, BUNDLE, ROLL |
   | 1 Bade Unit me | Kitne chhote unit | 144 |
   | Purchase Price, Base Price | 1 **chhote** unit ka, bina GST | 0.40, 0.60 |
   | Bade Unit ka Rate | Poora box lene par rate, bina GST. Khaali = hisaab se | 72 |

3. **Customers**: thekedar kholein. "Special rate, chhoot" me brand par % chhoot, "Badlein" me udhaar limit aur kitne din ka udhaar.

## Roz ka kaam

- **Billing**: search me `+1 BOX` dabayein to poora box, `+` dabayein to 1 piece. Ek hi maal ke box aur khule piece ek bill me aa sakte hain. Bill ki line me unit badal sakte hain.
- **Bhada, loading, cutting, site ka naam, gaadi number**: billing me "Bhada, loading, site" kholein.
- **Purchase**: box me kharidein to unit BOX rakhein aur box ka hi rate likhein. Stock piece me chadhega, 1 piece ka pada bhade ke saath nikal aayega.
- **Company ka naya rate**: Inventory > "Brand ka rate". Pehle dekhein, phir badlein.
- **Udhaar limit**: limit se upar ka udhaar bill staff nahi bana sakta, malik bana sakta hai.

## GST kaise lagta hai

- Bhada, loading aur cutting maal ki keemat ka hissa hain (CGST Act s.15(2)), isliye un par maal wala hi GST lagta hai. Bill me alag rate ka maal ho to bhada keemat ke hisaab se bant jata hai.
- Bhada GSTR-1, 3B, e-invoice aur Tally me usi maal ke HSN ke saath jata hai. Chhape bill par alag line dikhti hai.
- Maal wapas aaye to bhada wapas nahi hota. Poora bill ek saath wapas ho to "Bhada bhi lautayein" chun sakte hain.
- Inventory ke HSN box me hardware ke 38 aam HSN aur rate hain (Notification 9/2025-Central Tax (Rate), 22 Sept 2025 se). Ye sujhav hain; apne maal ka HSN CA se pakka karein.
- Eent (bricks) aur fawda-kudal (HSN 8201) list me nahi hain: inka rate yahan pakka nahi kiya gaya, CA se poochh kar daalein.

## Kya nahi hai

- Ek product ke do hi unit ho sakte hain (box + piece). Carton > box > piece jaise teen unit nahi.
- Serial/IMEI wale maal (jaise drill machine) me bada unit nahi lagta.
- Mistri ya thekedar ka commission, paint tinting machine aur sariya ka roz ka bhav apne aap lena nahi hai.
- Kiraye par auzaar dene ka hisaab nahi hai.
