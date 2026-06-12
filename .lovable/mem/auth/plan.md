# Plani i implementimit

Ndarje në 6 blloqe. Çdo bllok ka migrim DB + kod frontend/edge functions. Do t'i implementoj të gjitha radhazi pa pyetje shtesë pas miratimit.

## 1) Ndryshimi i super-adminit & shkëmbim adminësh

- Krijoj tenant të ri **"Shkolla Teknik Ekonomike Tirane"**.
- `juljan.kasapi@gmail.com` (krijohet nëse s'ekziston, pass `12345678`) bëhet **super_admin** + admin i tenant-it ekzistues **"Shkolla Profesionale Elbasan"** (zëvendëson Enkeledën aty).
- `enkeledabedhija@gmail.com` heq rolin super_admin, bëhet admin i tenant-it të ri **"Shkolla Teknik Ekonomike Tirane"**, pass reset në `12345678`.
- Të dhënat ekzistuese (920+ libra) mbeten te Shkolla Profesionale Elbasan.

Bëhet me edge function `admin-bootstrap` (një herë, e mbrojtur me kontroll që caller është aktualisht super_admin, ose me service role).

## 2) Libra dixhitalë (PDF)

**DB:**
- Te `librat` shtohet:
  - `lloji` enum (`fizik` | `dixhital`), default `fizik`.
  - `pdf_path text` (path në bucket).
- Bucket i ri privat **`digital-books`** me RLS: vetëm useri me kërkesë të aprovuar mund të lexojë (via signed URL nga edge function).

**UI (Librat.tsx):**
- Dialog "Shto libër": hapi i parë → radio "Fizik / Dixhital".
- Fizik → procedura ekzistuese pa ndryshim.
- Dixhital → në fund hap upload PDF (sasi forcohet =1, çmim opsional). Upload në bucket-in privat.

## 3) Regjistrimi i nxënësve

**DB:**
- Roli i ri `student` te `app_role`.
- Tabela ekzistuese `nxenesit` lidhet me `auth.users` me `user_id uuid` (nullable, që mos prishet legacy).
- Faqe publike `/register`: email, password, emër, mbiemër, klasë, **dropdown shkolle** (listë tenants jo të bllokuar — endpoint publik që kthen vetëm `id, school_name`).
- Pas signup: krijohet rresht në `nxenesit` me `tenant_id` = shkolla e zgjedhur, `user_id` = ID i ri, rol `student` te `user_roles` me atë `tenant_id`.

**Login.tsx:** shtohet linku "Regjistrohu si nxënës".

## 4) Portal nxënësi & kërkesat e huazimit

**DB — tabelë e re `huazim_kerkesat`:**
- `liber_id`, `student_user_id`, `nxenes_id`, `tenant_id`
- `data_kerkese_marrjes date`, `data_kerkese_kthimit date`
- `statusi`: `ne_pritje` | `aprovuar` | `refuzuar` | `marre` | `kthyer` | `demtuar`
- `koment_admin text`, `cmim_demtimi numeric`
- RLS: student sheh vetëm të vetat; admin sheh të tenant-it; super_admin sheh të gjitha.

**Faqe e re `/portali` (vetëm student):**
- Listë librash të shkollës (filtruar nga RLS sipas `tenant_id`).
- Buton "Kërko hua" → modal me dy data (marrje/kthim).
- Lista e kërkesave të mia me status.
- Për libra dixhitalë të aprovuar dhe brenda datave → buton "Lexo PDF".

**Te admin-i (faqe e re `/kerkesat`):**
- Listë kërkesash në pritje → butona Aprovo / Refuzo (me koment).
- Për kërkesa të aprovuara fizike → modal me 3 butona: **E mori**, **E ktheu**, **E dëmtoi** (koment + çmim → gjenerohet faturë PDF e thjeshtë me jsPDF).
- Çdo veprim përditëson `huazimet` ekzistuese (vazhdon legacy compatibility).

## 5) PDF viewer pa download

- Edge function `get-digital-book-url`: verifikon kërkesën është `aprovuar`, brenda datave, statusi jo `kthyer` → kthen **signed URL** afatshkurtër (5 min).
- Faqe `/lexo/:kerkesa_id`: përdor `react-pdf` (pdfjs) për render canvas — pa link download, pa right-click, pa selektim teksti, `Content-Disposition: inline`, watermark me emrin e nxënësit. (Shënim i ndershëm: çdo PDF viewer në browser është teknikisht kapërcyebal me screenshot — kjo bllokon flow-in normal të shkarkimit.)

## 6) Njoftime me Brevo

- Lidh konektorin Brevo (`standard_connectors--connect`).
- Edge function `send-notification` që dërgon email për:
  - Kërkesë e re → admin
  - Aprovim/refuzim → student
  - Kujtues afati kthimi (kur student logohet, kontroll i thjeshtë; cron opsional më vonë)
- Triggers thirren nga frontend pas insert/update.

---

## Rendi i ekzekutimit
1. Migrim DB (struktura: enum lloji, kolona pdf, tabela huazim_kerkesat, role student, bucket privat, RLS).
2. Edge function `admin-bootstrap` + run një herë për shkëmbimin e roleve dhe krijimin e tenant-it të ri.
3. Lidh Brevo + edge function `send-notification`.
4. Edge function `get-digital-book-url`.
5. UI: Librat (lloji + PDF upload), Login (link register), faqe Register, faqe Portali, faqe Kërkesat (admin), faqe Lexo PDF.
6. Rigjenerim types + integrim Brevo në flow-et përkatëse.

A miratohet ky plan? Pas miratimit i implementoj të gjitha pa pyetje shtesë.