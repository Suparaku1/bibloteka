
## Plani i implementimit — Multi-Tenant Library Platform

### 1. Pastrimi i brandingut të hardcoded
- `index.html`: hiq çdo emër shkolle të hardcoded nga title/description, vendos title gjenerik "Biblioteka" dhe lëviz vlerat dinamike te runtime (react-helmet-async).
- Hiq favicon ekzistues dhe përdor vetëm favicon dinamik nga konfigurimi i bibliotekës.
- `AppSidebar.tsx`: hiq subtitle-n e shkollës; në vend të saj shfaq `tenant.school_name` dinamik (fallback "Biblioteka").
- `Login.tsx`, `Dashboard.tsx`, çdo toast/modal: zëvendëso referencat statike me të dhëna nga tenant context.

### 2. Skema e re e databazës (multi-tenant)
Migrim i ri që shton:

```
tenants
  id, school_name, logo_url, favicon_url, admin_name,
  owner_user_id, is_blocked, created_at, updated_at

app_role enum: + 'super_admin'
```

Shto kolonë `tenant_id uuid` te: `librat`, `nxenesit`, `huazimet`, `autoret`, `kategorite`.
- Backfill: krijo një tenant "default" për super-admin (enkeledabedhija@gmail.com) dhe vendos `tenant_id` te të gjitha rreshtat ekzistues (920 libra etj.) → ruan plotësisht të dhënat aktuale.
- `user_roles`: shto `tenant_id` (nullable për super_admin që është global).

Funksione SECURITY DEFINER:
- `is_super_admin(_uid)` 
- `current_tenant_id()` → tenant-i i user-it të loguar (nga `user_roles`)
- `can_access_tenant(_uid, _tenant_id)` → true nëse super_admin OR i takon tenant-it

RLS i ri për të gjitha tabelat e të dhënave:
- SELECT/INSERT/UPDATE/DELETE: `can_access_tenant(auth.uid(), tenant_id)`
- Heq policies aktuale "publike per lexim" (sigurim i izolimit).

Tabela `tenants`:
- SELECT: super_admin sheh të gjitha; admin sheh vetëm të tijën.
- INSERT/DELETE/UPDATE: vetëm super_admin (admin mund të update branding-un e tenant-it të vet me policy të veçantë).

GRANT-et përkatëse për çdo tabelë të re.

### 3. Edge functions
- `create-admin` (ekzistues): rifaktoro që të kërkojë super_admin, të krijojë user-in dhe një `tenant` të ri me `owner_user_id`, dhe role `admin` me `tenant_id`.
- `delete-admin` (e re): super_admin fshin user + tenant + të dhënat (ose vetëm bllokon, sipas flag-ut `is_blocked`).
- `import-access-db` (e re): pranon `.mdb`/`.accdb` upload, parsohet në server me `mdb-tools` (jo i disponueshëm në Deno) → përdor parsim në klient me `mdb.js` ose `node-mdbtools` alternative. Realistikisht: bëj parsing në frontend me bibliotekën `mdb-reader` (npm, pure JS), pastaj insert batch në Supabase. Edge function nuk nevojitet.

### 4. Tenant context në frontend
- Krijo `TenantContext` që pas login-it merr `tenants` row + rolin e user-it.
- Aplikon `school_name`, `logo_url`, `favicon_url` dinamikisht (përmes `react-helmet-async` për favicon/title dhe propaganda në Sidebar/Header).
- Të gjitha query-t Supabase mbështeten te RLS — nuk kërkojnë filtrim manual të tenant_id (insert-et kalojnë `tenant_id = current_tenant_id()` default ose e vendosim eksplicit).

Shto kolonë default `tenant_id` me trigger `BEFORE INSERT` që e vendos automatikisht nga `current_tenant_id()` nëse është NULL.

### 5. Faqja `Adminat.tsx`
- Vetëm për super_admin (gate me `is_super_admin`).
- Formë: emër, mbiemër, email, password, **emër shkolle** (krijon tenant menjëherë).
- Listë admins me kolona: emër, email, shkollë, status; veprime: blloko/zhblloko, fshi.
- Admini i ri pasi loguhet shkon te faqe `Cilësimet e Bibliotekës` ku ngarkon logo, favicon dhe konfirmon emrin.

### 6. Faqe e re `Cilesimet.tsx` (Settings)
- Çdo admin (përfshirë super_admin) mund të editojë `school_name`, `logo_url`, `favicon_url`, `admin_name` për tenant-in e vet.
- Upload logo/favicon → Supabase Storage bucket `tenant-branding` (i ri, public read).

### 7. Import nga Microsoft Access
- Buton i ri te `Librat.tsx`: "Importo nga Access (.mdb/.accdb)".
- Përdor `mdb-reader` (npm) për parsing client-side.
- User zgjedh tabelën dhe mapon kolonat → preview → konfirmim → batch insert me `tenant_id` aktual.
- Ruan import-in manual dhe me barcode pa ndryshime.

### 8. Ruajtja e të dhënave të super-admin
- Migrim do të krijojë tenant default me emrin aktual të shkollës dhe ta caktojë te super_admin-i ekzistues, që asgjë nuk humbet — vetëm tani është dinamike dhe e ndryshueshme nga UI.
- Librat, nxënësit, huazimet etj. lidhen automatikisht me këtë tenant.

### 9. Hapat e rendit të zbatimit
1. Migrim DB (tenants, tenant_id, super_admin role, RLS, triggers, GRANTs, backfill).
2. Approve migration → rigjeneron `types.ts`.
3. Rifaktoro `AuthContext` + krijo `TenantContext`.
4. Përditëso çdo faqe që bën `insert` për të mos thyer RLS.
5. Rifaktoro `Adminat.tsx` + edge function `create-admin` + e re `delete-admin`.
6. Krijo `Cilesimet.tsx` + storage bucket.
7. Shto import nga Access.
8. Pastrimi i brandingut të hardcoded + `react-helmet-async` për title/favicon dinamik.
9. Testim manual i izolimit.

### Shënime teknike
- `mdb-reader` punon në browser (pure JS), s'duhet serveri.
- Super-admini identifikohet me rol `super_admin` te `user_roles` (jo me email hardcoded në kod) — kjo është më e sigurt.
- Backfill i migracionit lidh emailin `enkeledabedhija@gmail.com` me rolin `super_admin` dhe me tenant-in default.

A e miraton planin që të filloj implementimin?
