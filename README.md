# ClinicFlow AI 🏥

### AI-Powered Multi-Specialty Clinic Management Platform

ClinicFlow AI is a full-stack clinic management platform designed to streamline healthcare operations by connecting patients, doctors, clinic staff, and administrators through a unified digital system.

The platform combines appointment management, patient records, doctor workflows, staff operations, billing, laboratory management, pharmacy workflows, and AI-assisted healthcare administration.

> Project status: Initial development and architecture setup.

## 🎯 Project Objectives

- Simplify clinic appointment management.
- Centralize patient and doctor information.
- Improve communication between clinic departments.
- Digitize routine clinic operations.
- Provide role-based dashboards and access control.
- Introduce responsible AI assistance into clinic workflows.

## 👥 Application Modules

### 1. Patient Portal
- Patient registration and login.
- Doctor discovery and specialty filtering.
- Appointment booking and management.
- Medical records and laboratory reports.
- Notifications and clinic information assistant.

### 2. Doctor Portal
- Doctor dashboard and availability.
- Appointment and patient management.
- Consultation workspace.
- Medical notes and observations.
- Laboratory requests.
- AI-assisted clinical documentation.

### 3. Staff Portal

A unified portal with designation-specific functionality:

- Receptionist
- Nurse
- Laboratory Technician
- Billing Executive
- Pharmacist
- Clinic Coordinator

### 4. Admin Portal
- Patient, doctor, and staff management.
- Department and service management.
- Appointment and schedule management.
- Staff permissions and access control.
- Reports, analytics, and audit logs.
- Clinic configuration.

### 5. AI Features
- Clinic information assistant.
- AI-assisted consultation summaries.
- Authorized patient-record summarization.
- Medical report explanation assistance.
- Patient-reported symptom intake.

AI-generated clinical content requires appropriate clinician review and approval. The platform is not intended to autonomously diagnose patients or prescribe medication.

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript |
| Styling | CSS |
| Routing | React Router |
| State Management | React Context API |
| HTTP Client | Axios |
| Forms | React Hook Form |
| Validation | Zod |
| Backend | Node.js, Express |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| Authentication | Secure cookie-based architecture |
| Password Hashing | bcrypt |
| Logging | Pino |
| Testing | Node.js Test Runner, Supertest |
| API Testing | Postman |
| Version Control | Git and GitHub |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## 🏗️ Project Architecture

```text
ClinicFlow AI
│
├── frontend/
│   └── React + Vite
│
├── backend/
│   └── Node.js + Express
│       └── MongoDB + Mongoose
│
└── README.md
```

The frontend communicates with the backend through REST APIs. The backend handles authentication, authorization, business logic, database operations, and AI service integration.

## 📁 Project Structure

```text
clinicflow-ai/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── constants/
│   │   ├── controllers/
│   │   ├── jobs/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── templates/
│   │   ├── utils/
│   │   └── validators/
│   │
│   ├── tests/
│   └── package.json
│
├── .gitignore
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites

- Node.js LTS
- npm
- Git
- MongoDB Atlas account
- Visual Studio Code

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd clinicflow-ai
```

### 2. Setup frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend development server:

`http://localhost:5173`

### 3. Setup backend

Open another terminal:

```bash
cd backend
npm install
```

Create a `.env` file using `.env.example` as a reference and configure the required values.

### Prescription PDF viewing and downloads

Prescription PDFs are stored as authenticated Cloudinary image assets and streamed through the authenticated backend API. In the Cloudinary Console, open **Security** for the product environment configured by `CLOUDINARY_CLOUD_NAME` and enable **Allow delivery of PDF and ZIP files**. Cloudinary blocks PDF delivery by default for some accounts; when blocked, both doctor and patient document requests fail because both portals use the same backend delivery service. The backend logs Cloudinary's response status and safe error header locally to help diagnose storage delivery failures.

Start the backend:

```bash
npm run dev
```

Backend server:

`http://localhost:5000`

### Appointment reminders

After MongoDB connects and the appointment and notification indexes are initialized, the API process starts an appointment reminder poller. It checks confirmed appointments every minute by default and creates in-app notifications at the configured lead times (24 hours and 1 hour by default). Configure `APPOINTMENT_REMINDER_INTERVALS_MINUTES` as a comma-separated list and `APPOINTMENT_REMINDER_POLL_INTERVAL_MS` to change the policy. All appointment comparisons use stored UTC instants; reminder appointment dates are displayed in the patient's browser timezone.

Reminder event identities include appointment ID, lead time, and scheduled UTC instant. The existing unique notification index arbitrates concurrent inserts across backend instances. A failed notification insert is retried on later polls. If the process restarts, it scans still-upcoming confirmed appointments and recovers due reminders; when a longer reminder was missed into a shorter reminder window, only the shorter reminder is created. This is a lightweight database poller, not a durable job queue: downtime can make a reminder late, and an appointment that passes while all backend instances are offline will not receive a reminder. At least one backend instance must remain running for timely delivery.

### 4. Run backend tests

```bash
cd backend
npm test
```

## 🔐 Backend Environment Variables

Create `backend/.env`:

```env
PORT=5000
NODE_ENV=development

MONGODB_URI=your_mongodb_connection_string

CLIENT_URL=http://localhost:5173

LOG_LEVEL=debug

# Pharmacy near-expiry warning window in days (default: 30).
PHARMACY_EXPIRY_WARNING_DAYS=30
```

Never commit actual credentials, API keys, passwords, or database connection strings to GitHub.

For deployment, set the Render backend's `CLIENT_URL` to the deployed Vercel frontend origin (for example, `https://your-app.vercel.app`). The backend uses this URL for CORS and for email verification and password-reset links. The Vercel rewrite in `frontend/vercel.json` allows direct visits to frontend routes such as `/reset-password?token=...`.

## 🧪 Testing

The project uses:

- Node.js built-in test runner.
- Supertest for HTTP API testing.
- Postman for manual API testing.
- Future frontend component and end-to-end testing.

## 🔒 Security Considerations

- Password hashing using bcrypt.
- Role-based and permission-based access control.
- Secure authentication cookies.
- API rate limiting.
- Request validation.
- HTTP security headers.
- Restricted CORS configuration.
- Sensitive information redaction in logs.
- Audit logging for sensitive operations.

Use synthetic patient data during development and testing. Production healthcare data requires appropriate privacy, security, consent, and regulatory safeguards.

## 🚀 Planned Development Roadmap

1. Project initialization and architecture.
2. Frontend design system.
3. Public website and landing page.
4. Patient, doctor, staff, and admin interfaces.
5. Authentication and authorization.
6. Backend API development.
7. MongoDB data models.
8. Appointment and clinic workflows.
9. AI service integration.
10. Testing and security.
11. Deployment and production readiness.

## 📌 Future Enhancements

- Retrieval-Augmented Generation (RAG).
- AI-powered clinic knowledge assistant.
- ABDM and FHIR integration exploration.
- Advanced analytics.
- Multi-clinic support.
- Automated operational notifications.

## 📄 Project Status

ClinicFlow AI is under active development. Features and documentation will evolve as implementation progresses.
# Development doctor account

Doctor accounts are created by trusted clinic administration; there is no public doctor registration route. For local development only, the backend includes an opt-in seed command. It creates one synthetic doctor account, uses the existing bcrypt password hashing, and refuses to run unless `NODE_ENV=development`. It never changes an existing account.

In `backend/.env`, set a synthetic email, a unique password (at least 12 characters), and name:

```env
NODE_ENV=development
DEV_DOCTOR_EMAIL=doctor.dev@example.test
DEV_DOCTOR_PASSWORD=use-a-unique-local-password-here
DEV_DOCTOR_NAME=Dr. Sample Clinician
```

Keep the password in the ignored local `.env` file or a local process environment; do not commit it or share it. From `backend`, run `npm run seed:doctor:dev`. Use `DEV_DOCTOR_EMAIL` and the locally configured `DEV_DOCTOR_PASSWORD` in the existing `/login` form. The seed marks only this new development record active and email-verified so it can use the ordinary login flow. Do not set these credentials or run this command in production.

# Development staff accounts

Staff accounts are created by trusted clinic administration; there is no public staff registration route. For local development only, the backend includes an opt-in seed command for the six designations the repository supports. It reuses the existing bcrypt password hashing and the existing `staff` role, refuses to run unless `NODE_ENV=development`, never changes an existing account's password or profile, and creates synthetic tasks, notifications, schedule data, and activity only.

## Seeded accounts

| Designation | Email |
| --- | --- |
| Receptionist | `receptionist.dev@example.test` |
| Nurse | `nurse.dev@example.test` |
| Lab Technician | `lab.dev@example.test` |
| Billing Executive | `billing.dev@example.test` |
| Pharmacist | `pharmacist.dev@example.test` |
| Clinic Coordinator | `coordinator.dev@example.test` |

## Configure passwords

Passwords are never stored in source control. Set one shared password in the ignored `backend/.env` file:

```env
NODE_ENV=development
DEV_STAFF_PASSWORD=use-a-unique-local-password-here
```

Optionally, override the shared password for any designation with `DEV_STAFF_RECEPTIONIST_PASSWORD`, `DEV_STAFF_NURSE_PASSWORD`, `DEV_STAFF_LAB_TECHNICIAN_PASSWORD`, `DEV_STAFF_BILLING_EXECUTIVE_PASSWORD`, `DEV_STAFF_PHARMACIST_PASSWORD`, or `DEV_STAFF_CLINIC_COORDINATOR_PASSWORD`. Passwords must be 12-72 UTF-8 bytes. Use synthetic passwords only; do not reuse real credentials.

## Seed, reset, and log in

From `backend`:

```bash
npm run seed:staff:dev
```

The command is idempotent: rerunning it reuses the same six accounts and does not create duplicate accounts, tasks, notifications, schedule entries, or activity records. It prints the account emails but never prints passwords.

The seed never changes an existing account's password or profile. If you change `DEV_STAFF_PASSWORD` after the accounts already exist, either keep using the original password or remove the six seeded accounts from the development database and run the seed again.

To remove only the synthetic staff records (tasks, notifications, and activity created by this seed) before reseeding, run:

```bash
npm run seed:staff:dev -- --reset
```

The reset keeps the six staff accounts and any non-seed records. To delete the accounts too, remove them manually from the development database.

Log in through the existing `/login` form with any seeded email and its configured password. The API returns `role: "staff"` with the account's `designation`, and the app routes staff to `/staff/dashboard`. Staff tokens are denied access to patient and doctor portal routes.

Do not set these credentials or run this command in production. The seed refuses to run unless `NODE_ENV=development`.

