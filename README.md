<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/ebdd88ff-6ea1-4151-b049-3da345fdeae9

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Deploy on Vercel

1. Import this repository into Vercel and select **Vite** as the Framework Preset.
2. Set the Build Command to `npm run build` and the Output Directory to `dist`.
3. Add the required server-side environment variables in the Vercel project settings:
   - `GEMINI_API_KEY` for AI features
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for authentication and database features
4. Deploy. The `api/[...path].ts` function forwards `/api/*` requests to the Express API.

Do not prefix these variables with `VITE_`; keep `SUPABASE_SERVICE_ROLE_KEY` secret. Redeploy after changing environment variables. Large image uploads may exceed Vercel's function request-size limit.
