# ZDocs05 Checklist Sync Worker (Cloudflare Worker + KV)

Tiny serverless API that persists `zdocs05` Markdown checklist progress in Cloudflare KV so checkboxes stay synced across all browsers and devices.

## One-Time Setup & Deploy

1. **Install Wrangler**:
   ```bash
   cd worker
   npm install
   ```

2. **Log in to Cloudflare**:
   ```bash
   npx wrangler login
   ```

3. **Create the KV namespace**:
   ```bash
   npx wrangler kv namespace create CHECKLIST_KV
   ```
   Copy the returned `id` into `worker/wrangler.toml` (replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`).

4. **Set your personal sync passphrase** (used to authorize writes/resets):
   ```bash
   npx wrangler secret put SYNC_SECRET
   ```
   Enter any strong passphrase you'll remember.

5. **Deploy the Worker**:
   ```bash
   npm run deploy
   ```
   Cloudflare will print your Worker URL, e.g.:
   `https://zdocs05-checklist-sync.<your-subdomain>.workers.dev`

6. **Point `zdocs05` at your Worker URL**:
   - **Production (GitHub Pages)**: Add `VITE_CHECKLIST_API_URL` as a GitHub Actions Variable (`https://zdocs05-checklist-sync.<your-subdomain>.workers.dev`).
   - **Local dev**: Create `.env.local` in the `zdocs05` repo root:
     ```bash
     VITE_CHECKLIST_API_URL=https://zdocs05-checklist-sync.<your-subdomain>.workers.dev
     ```

## Local Development

```bash
cd worker
# Create a local dev secret (gitignored):
echo "SYNC_SECRET=dev-secret" > .dev.vars
npm run dev
```

Then in `zdocs05/.env.local`:
```bash
VITE_CHECKLIST_API_URL=http://127.0.0.1:8787
```
