# ACE Club Certificate Automator

A production-ready full-stack MERN application that automates certificate generation and email distribution for college workshops, hackathons, and events. Built with React (Vite), Node.js, Express, Multer, `xlsx` (Excel parser), `canvas` (graphics compiler), and `nodemailer` (SMTP client).

## 🚀 Key Features

- **Double-Asset Upload**: Upload certificate templates (PNG/JPG) and participant directories (Excel `.xlsx`/`.xls`) simultaneously.
- **Drag-and-Drop Positioning**: Adjust name placement coordinates on a scale-mapped interactive canvas preview without typing numbers.
- **Dynamic Text styling**: Customize Font Family, Font Size, Font Color, Bold, Italic, and Text Alignment.
- **Background Multi-Tasking**: Offloads certificate compilation and mailing tasks to background thread loops to prevent HTTP timeouts.
- **Real-Time Dashboards**: Status bar metrics showing Total List, Generated, Mails Sent, and Fails alongside auto-polling terminal-style logs.
- **Smart Queue & Retry**: Skip successfully sent emails in future retries, and trigger dedicated `/retry` jobs for failed attempts to avoid duplicates.
- **Bulk Export & Log Reports**: Stream all generated certificates in a single compressed ZIP file, or download CSV logs of delivery results.

---

## 📂 Project Structure

```text
├── client/                 # React Frontend (Vite)
│   ├── src/
│   │   ├── App.jsx         # Main UI dashboard and client logic
│   │   ├── App.css         # Styling system (Dark/slate theme, layout)
│   │   └── main.jsx        # App entry point
│   ├── package.json        # Frontend configuration
│   └── vite.config.js      # Vite build settings
│
└── server/                 # Express Backend
    ├── uploads/            # Temporary disk storage for uploaded excel and templates
    ├── generated/          # Rendered PNG certificates
    ├── utils/
    │   └── excelReader.js  # Spreadsheet parser and header-matching utility
    ├── services/
    │   ├── certificateService.js  # node-canvas drawing wrapper
    │   └── emailService.js        # nodemailer SMTP sender configuration
    ├── controllers/
    │   └── certificateController.js # Background tasks orchestration and logging
    ├── routes/
    │   └── certificateRoutes.js   # Route-to-controller mapping rules
    ├── index.js            # Express server initialization
    ├── .env.example        # Environment variable sample
    └── package.json        # Backend configuration
```

---

## 🛠️ Getting Started

### Prerequisites

Ensure you have [Node.js](https://nodejs.org/) installed (v18+ recommended).

### 1. Setup the Server

1. Navigate to the `server/` directory:
   ```bash
   cd server
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` (optional, as the UI supports credential overrides):
   ```bash
   cp .env.example .env
   ```
4. Start the server in development mode (using nodemon):
   ```bash
   npm run dev
   ```
   The backend will start running at `http://localhost:5000`.

### 2. Setup the Client

1. Open a new terminal window and navigate to the `client/` directory:
   ```bash
   cd client
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the Vite development server:
   ```bash
   npm run dev
   ```
   Open the browser at `http://localhost:5173`.

---

## 📧 Configuring Google SMTP App Password

To distribute emails via Gmail, Google requires an **App Password** instead of your primary password.

1. Go to your [Google Account Console](https://myaccount.google.com/).
2. Enable **2-Step Verification** under the Security tab.
3. Search for **App Passwords** in the search bar or go directly to [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
4. Enter an app name (e.g., "Certificate Mailer") and click **Create**.
5. Copy the generated **16-character code** (formatted like `xxxx xxxx xxxx xxxx`).
6. Paste this code into the **App Password** field in the UI.

---

## 📊 Sample Excel Format

Your uploaded Excel sheet (.xlsx or .xls) must contain at least the following column headers (case-insensitive, matched dynamically):

| Name | Email |
| :--- | :--- |
| John Doe | john.doe@example.com |
| Alice Smith | alice.smith@example.com |
| Bob Johnson | bob.johnson@example.com |

Additional rows with empty or missing data will automatically be flagged as warnings and skipped safely.
