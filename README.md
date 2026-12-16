# CliniQ – Clinic Appointment and Patient Records System (Frontend)

Nuxt 3 · Vue 3 · Pinia · TypeScript · Lucide icons. Synthetic data only (resets on refresh).

## Run
```bash
pnpm install        # or npm install
pnpm dev            # http://localhost:3000
pnpm build          # production build
```
`package.json` uses `latest` for `pinia`, `@pinia/nuxt` and `@lucide/vue`. For reproducible installs,
copy the exact versions from your existing project's `package.json` (documentation: Nuxt 3.21.x, Pinia 4.x, Lucide Vue 1.60.x).

Copy `.env.example` to `.env` and set `NUXT_PUBLIC_API_BASE` when the backend is ready.

## Prototype login
Any valid email + password of 6+ characters. The **Operational role** select decides the workspace
(Admin / Receptionist / Doctor). Roles can also be switched from the profile menu in the header.

## Design
Dark glass interface (inspired by the supplied reference) built from the Figma palette: floating rail menu that expands on hover/focus, glass panels, ring chart, in-week visit cards, animated ECG line, hover lifts. No illustrations.

## Booking flow
- `components/AppointmentForm.vue` – one-screen booking dialog (department, doctor, patient, purpose, then calendar + slots).
- `components/MonthCalendar.vue` – reusable month calendar; every date shows a mark (✓ available, lock = fully booked, slashed calendar = no office, number = visits).
- `components/AvailabilityCalendar.vue` – doctor calendar + slots panel.
- `pages/appointments.vue` – full month calendar; pick any date to see its visits.
- Slot marks (text + icon + color, never color alone):
  - **Available** – mint, ✓ badge, selectable
  - **Booked** – gray, lock badge, disabled
  - **No office** – hatched gray, slashed-calendar badge, disabled (Sundays, doctor leave dates, or outside the doctor's shift)
- `components/DoctorSlotsModal.vue` – "View slots / View availability"; picking an available slot opens the wizard with doctor, date and time preselected (Admin / Receptionist only).
- Duplicate-booking validation (doctor + department + date + time) lives in the Pinia action `addAppointment`.

## Structure (as in the documentation)
```
app.vue · nuxt.config.ts · package.json
assets/css/main.css      design tokens + responsive styles
components/              logo, header, sidebar, page header, modal shell, booking dialog, month + availability calendars
data/clinic.ts           synthetic doctors, appointments, patients, staff, specialties
layouts/default.vue      authenticated shell
middleware/auth.global.ts  auth + role-route checks (UX only, not a security boundary)
pages/                   login, dashboard, appointments, patients, staff, specialties, doctors, schedules, records, audits
services/clinic-api.ts   typed $fetch boundary for the future REST API
stores/clinic.ts         Pinia state and actions
types/clinic.ts · utils/ shared types, schedule helpers, role route matrix
```

## Notes
- "Today" is the real date. If you run it on a Sunday (clinic closed), the next opening day is used so the demo data lines up.
- Never put real patient data in this prototype (Data Privacy Act of 2012, RA 10173).

## Instructor feedback (added)
- **Explanation for every interface:** every page and dialog has a collapsible "About this screen" panel (purpose, who uses it, how to use it, rules and feedback). The text lives in `data/help.ts`. A matching written explanation for each documentation figure is in the separate "Explanation of Every Interface" document.
- **Photo on patient registration:** `components/PhotoInput.vue` (upload, or camera capture), a consent checkbox, and avatars with the photo in the registry, appointment tables, profile, and medical records (`components/PatientAvatar.vue`). Photos are kept in memory only (prototype) and are cropped to a 360 px square JPEG.
