// "About this screen" explanations: one entry per page and per dialog (instructor requirement).
export interface Guide {
  title: string
  purpose: string
  who: string
  steps: string[]
  rules: string[]
}

export const GUIDES: Record<string, Guide> = {
  login: {
    title: 'Login',
    purpose: 'The single entry point for clinic staff. It opens the workspace that matches the role you choose.',
    who: 'Administrator, Receptionist, Doctor.',
    steps: ['Enter your email address and password.', 'Choose your operational role.', 'Press “Sign in securely”.'],
    rules: ['The email must be valid and the password needs 6 or more characters.', 'Prototype only: any valid-looking credentials work. Real sessions will come from the backend.']
  },
  '/': {
    title: 'Dashboard',
    purpose: 'A one-glance summary of the clinic day, tailored to your role.',
    who: 'All roles. Doctors see only their own appointments and workload.',
    steps: ['Read the four metric cards.', 'Check today’s schedule table and each visit’s status.', 'Open “In-week visits” to see what is coming in the next 7 days.', 'Use the quick actions to book, find a patient, or check availability.'],
    rules: ['Metrics combine synthetic clinic-wide figures with live counts from this session.', 'Status is always shown as a text label, never by color alone.', 'The New appointment button is hidden for Doctors.']
  },
  '/appointments': {
    title: 'Appointment scheduler',
    purpose: 'Review and manage visits for any date.',
    who: 'Administrator and Receptionist manage all visits. A Doctor sees and updates only their own.',
    steps: ['Pick a date on the calendar. A coral number means that many visits; a hatched mark means no office.', 'Search or filter the table by status.', 'Change a visit’s status in the Action column.', 'Press “New appointment” to book a visit.'],
    rules: ['Every status change is saved to the audit log and confirmed on screen.', 'A cancelled appointment releases its time slot.']
  },
  booking: {
    title: 'Book an appointment',
    purpose: 'Reserve a doctor’s slot on one screen without double-booking.',
    who: 'Administrator and Receptionist.',
    steps: ['Choose the department, then the doctor.', 'Choose the patient and the purpose of the visit.', 'On the calendar, pick a date marked with a green ✓.', 'Pick a time slot marked Available, then press “Confirm appointment”.'],
    rules: ['✓ = open slots, lock = fully booked, hatched = no office. Only available slots can be selected.', 'The system checks doctor, department, date, and time and rejects a duplicate with a clear message.']
  },
  '/patients': {
    title: 'Patient management',
    purpose: 'One searchable list of every patient, so records are not duplicated or lost.',
    who: 'Administrator and Receptionist register and edit. A Doctor has a read-only directory.',
    steps: ['Search by name, patient ID, or phone number.', 'Press “View record” to open a profile.', 'Press “Register patient” to add a new one.'],
    rules: ['Patient photos appear as avatars; patients without a photo show their initials.', 'Opening a record is written to the audit log.']
  },
  register: {
    title: 'Register a patient',
    purpose: 'Creates a new patient profile, including a photo for identification.',
    who: 'Administrator and Receptionist.',
    steps: ['Upload a photo or press “Take photo” to use the camera.', 'Enter the full name, age, gender, and mobile number.', 'Tick the consent box if a photo is attached.', 'Press “Create patient record”.'],
    rules: ['Name: 2+ characters. Age: whole number 0–120. Mobile: a valid Philippine number, such as 0912 345 6789.', 'A patient with the same name and phone number is rejected as a duplicate.', 'Photos: JPG, PNG, or WebP up to 5 MB, cropped to a square. The patient must agree to the photo (Data Privacy Act, RA 10173).']
  },
  'patient-view': {
    title: 'Patient profile',
    purpose: 'Shows one patient’s photo and demographic details.',
    who: 'Administrator and Receptionist can edit. A Doctor can only view.',
    steps: ['Review the details.', 'Press “Edit patient” to change them.'],
    rules: ['Clinical notes and prescriptions are not shown here; they stay in the doctor-only Medical Records workspace.']
  },
  '/staff': {
    title: 'Staff account management',
    purpose: 'Controls who can use CliniQ and in which role.',
    who: 'Administrator only.',
    steps: ['Review each account’s role and status.', 'Press “Add staff account” to create one.', 'Press “Manage” to edit an account.'],
    rules: ['Other roles cannot open this page; the route middleware redirects them.', 'Emails must be valid and unique.']
  },
  'staff-manage': {
    title: 'Staff account form',
    purpose: 'Creates or updates one staff account.',
    who: 'Administrator only.',
    steps: ['Edit the name, email, role, and status.', 'Press the save button.'],
    rules: ['Changing a role immediately changes which workspaces the account can open.', 'Suspended accounts keep their history but should not be used to sign in.']
  },
  '/specialties': {
    title: 'Specialty management',
    purpose: 'Organizes the clinic’s departments and their assigned doctors.',
    who: 'Administrator only.',
    steps: ['Type a name under “New specialty” and press “Add specialty”.', 'Press “Manage department” on a card to edit it.'],
    rules: ['Duplicate department names are rejected.']
  },
  department: {
    title: 'Manage department',
    purpose: 'Renames a department and updates its assigned doctor count.',
    who: 'Administrator only.',
    steps: ['Change the name or the doctor count.', 'Press “Save department”.'],
    rules: ['The name is required and unique. The count is a whole number from 0 to 50.', 'Renaming updates the department on its doctors and appointments.']
  },
  '/doctors': {
    title: 'Doctors & staff',
    purpose: 'Shows who is covering the clinic today.',
    who: 'Administrator.',
    steps: ['Check each doctor’s status, shift, and patient count.', 'Press “View availability” to open their calendar.'],
    rules: ['A green dot and the label “Available” mean the doctor has office hours today; “No office” means they do not.']
  },
  '/schedules': {
    title: 'Doctor schedules',
    purpose: 'Compares every doctor’s shift and workload for today.',
    who: 'Administrator manages. Receptionist views and books.',
    steps: ['Read the shift and patient load for each doctor.', 'Press “View slots” to see the calendar and book an available slot.'],
    rules: ['The bar shows booked slots out of the slots in the doctor’s shift.']
  },
  slots: {
    title: 'Doctor availability',
    purpose: 'Shows exactly when a doctor can be booked.',
    who: 'Administrator and Receptionist.',
    steps: ['Pick any date. Each date carries a mark.', 'Choose an Available slot to start a booking with the doctor, date, and time already filled in.'],
    rules: ['✓ = open slots, lock = fully booked, hatched = no office (day off, leave, or outside the shift).', 'Past dates and dates more than 90 days ahead are disabled.']
  },
  '/records': {
    title: 'Medical records & prescriptions',
    purpose: 'A restricted list of the patients whose clinical records the doctor may open.',
    who: 'Doctor only.',
    steps: ['Check the three summary cards.', 'Press “Open record” on a patient.'],
    rules: ['Access is logged for privacy and accountability.', 'Administrators and Receptionists cannot open this page.']
  },
  consultation: {
    title: 'Consultation record',
    purpose: 'Where the doctor records the consultation itself.',
    who: 'Doctor only.',
    steps: ['Write the clinical notes and press “Save clinical notes”.', 'Review the medical history.', 'Add prescriptions with a medication, dosage, and instructions.', 'Update the status of today’s appointment.'],
    rules: ['Notes need 5+ characters and are added with the doctor’s name and time; earlier notes are never overwritten.', 'A prescription needs a medication and a dosage.']
  },
  '/audits': {
    title: 'Audit logs',
    purpose: 'A traceable record of who accessed or changed what.',
    who: 'Administrator only.',
    steps: ['Read the newest activity first.', 'Press “Export log” to download a CSV file.'],
    rules: ['Each entry lists the time, staff member, action, and affected record.', 'In production the log must be immutable.']
  }
}
