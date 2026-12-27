# Shape Fashion Studio

## Deploy with a working admin dashboard

This project uses a Vercel Node function and a remote Turso database. The database is required so admin edits and quote enquiries persist between Vercel function runs.

1. Create a Turso database and copy its database URL and read/write auth token.
2. Push this project to GitHub and import the repository in Vercel.
3. In Vercel Project Settings → Environment Variables, add these Production values:
   - `TURSO_DATABASE_URL`: your Turso database URL
   - `TURSO_AUTH_TOKEN`: your Turso database auth token
   - `STUDIO_ADMIN_TOKEN`: the strong admin token provided in chat
4. Deploy the project. The app creates its tables and starter content on first run.
5. Open `https://your-site/#studio-admin` and sign in with `STUDIO_ADMIN_TOKEN`.

The dashboard edits the homepage, sections and catalogue; publishes saved changes; accepts image uploads; and lets you review and update quote enquiries. Uploaded images and site content are stored in Turso. Consultation buttons open WhatsApp.

Keep the database credentials and admin token in Vercel environment variables. Do not commit them to Git. Local SQLite data under `data/` is ignored by Git and is not included in the deployment.

## Local preview

Install Node.js 22.13 or newer, then run:

```sh
npm install
STUDIO_ADMIN_TOKEN='replace-with-a-long-random-secret' npm start
```

Open `http://localhost:3000`. Without Turso environment variables, the server uses a local SQLite database under `data/`.
