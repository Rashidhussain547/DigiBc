# BC Hisab

Mobile-first dark theme React app — committee (BC) ka hisab kitab. Data browser ke `localStorage` mein save hota hai.

## Features
- Home par nayi BC banao: naam, total members, per month amount, start month, total mahine (end month khud nikalta hai)
- Members add karo aur unka BC uthany ka mahina chuno
- Mahine wise filter: har mahine kis ne paid/unpaid kiya, cash ya online, kis date ko
- BC uthany wale member par "BC Delivered" status
- Backup / Restore (JSON file) taake data kabhi lost na ho
- Offline chalta hai (service worker) aur Chrome se "Add to Home screen" ho sakta hai

## Chalane ka tareeqa
```bash
npm install
npm run dev      # local test
npm run build    # production build -> dist/
```

## GitHub par deploy (GitHub Pages)
1. Repo banao aur ye saari files push karo (branch: `main`)
2. Repo > Settings > Pages > Source: **GitHub Actions**
3. Push karte hi `.github/workflows/deploy.yml` khud build karke deploy kar dega

Ya Vercel / Netlify par repo import kar do (Build command: `npm run build`, Output: `dist`).

## Mobile par shortcut
Chrome mein site kholo → ⋮ menu → **Add to Home screen** (ya **Install app**).
