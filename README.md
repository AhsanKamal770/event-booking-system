# Event Hall Booking Management System

A production-ready, offline-first Windows desktop application built with **Electron.js**, **React**, **Vite**, **Tailwind CSS**, **Recharts**, and **IndexedDB (Dexie.js)**.

## Technology Stack
- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Recharts, Lucide Icons
- **Desktop Runtime & Backend:** Electron.js (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`), Node.js Main Process, IPC, `preload.js`
- **Database:** IndexedDB via Dexie.js (versioned schema, migrations, atomic transactions)
- **Packaging & Updates:** Electron Builder (Windows NSIS installer), Electron Updater (GitHub Releases)

## Development Commands
```powershell
npm install
npm test
npm run dev
```

## Production Windows Installer Build
```powershell
npm run dist:win
```
The Windows NSIS installer will be generated in `installer/dist/`.

## Issuing Signed Offline Licenses
```powershell
node scripts/generate-license.mjs --to "Royal Event Halls" --plan "Pro" --days 365
```
