# SGT website: new setup

1. Create a new empty GitHub repo and upload everything in this folder (package.json must be at the repo root).
2. In Vercel: Add New > Project > import that repo. Framework: Vite (auto-detected). Build command: npm run build.
3. In the Vercel project: Storage > Create Database > Neon (Postgres) > connect it to the project.
   This adds the DATABASE_URL environment variable. The table is created automatically on the first request.
4. Deploy (or Redeploy) the project.
5. Open https://YOUR-SITE/#/admin and sign in as "admin" (main admin password is the one stored in server/admin.js).
6. Add other admins in Admin > Admins. Each one gets the same full dashboard.
7. To show the Gallery: Admin > Pages > Gallery > untick galleryUnderMaintenance > Save and publish.

Vacancies are in Admin > Careers and appear on the Careers page (#/careers).
Removing, hiding or moving a block publishes at once. Text edits need "Save and publish".
