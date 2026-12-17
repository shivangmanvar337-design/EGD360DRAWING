# EGD Drafting Studio — Website UI Modernization Deployment Guide (v4.2.2)

## What Changed
- **Old Website UI Removed**: Removed `#egd-web-studio-v4-css`, `.egdw-sidebar`, `.egdw-topbar`, `.egdw-pill-bar`, duplicate desktop `.folder-grid`/`.hero-card` remnants, and legacy `#egdThreeFoldersV341` 3-folder override from `website/index.html` (and synced `website/404.html`).
- **Modern Responsive Android-Matching UI Added**: Installed `#egd-modern-android-web-v422-css` and `initEgdModernWebsiteV422()` (`window.EGD_WEBSITE_EDITION = '4.2.2-MODERN-WEB'`) with blue gradient `.photo-top-bar` headers, white/light-blue card surfaces, blue/green/orange/purple/cyan category indicators, responsive 2-column tablet/desktop grids (`.egd-v422-grid-2`), and adaptive `.mob-bottom-nav`.
- **Screens Modernized**: Home, All Chapters (Chapters 1–7 with live counts + Syllabus strictly outside chapters), Chapter Detail (Sheet Questions, Assignment Questions, PYQ, Theory, AI Solved Questions + live Custom Firebase Folders), Question List, Theory, and role-gated Developer controls.
- **Strictly Preserved**: Firebase project (`gen-lang-client-0312185195`), Firebase Auth (`egdSecureAuthV320`), Firestore/RTDB/Storage rules, Cloudflare Worker API (`egd-pro-fcm-backend.shivangmanvar337.workers.dev`), AI Tutor, UPI/Premium payments, FCM Notifications, v4.2.1 Folder/Role security, and Android assets (`android/app/src/main/assets/`).

## Cloud Shell Deployment Steps

```bash
cd ~ && \
rm -rf ~/egd_tmp && \
unzip -o ~/EGD_Drafting_Studio_v4.2.2_WEBSITE_MODERNIZED_SOURCE.zip -d ~/egd_tmp && \
([ -d ~/EGD360DRAWING/.git ] || git clone https://github.com/shivangmanvar337-design/EGD360DRAWING.git ~/EGD360DRAWING) && \
cd ~/EGD360DRAWING && \
git checkout main && \
git pull origin main && \
cp -rf ~/egd_tmp/EGD360DRAWING/* . && \
git add -A && \
git commit -m "Modernize Website UI v4.2.2 to match updated Android App" && \
git push origin main && \
rm -rf ~/egd_tmp
```

### Live Hosting & Worker Deployment
```bash
# Deploy Website to https://egd360drawing.web.app/
cd ~/EGD360DRAWING/website && firebase deploy --only hosting

# (Optional) Deploy Cloudflare Worker
cd ~/EGD360DRAWING/worker && npm install && npx wrangler deploy
```
