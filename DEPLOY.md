# Deploy SecureFile to Vercel

## 1. Online database (MongoDB Atlas)
1. Create a free cluster at https://www.mongodb.com/atlas
2. Database Access: add a database user and password.
3. Network Access: allow 0.0.0.0/0 (Vercel has no fixed IP, so use a strong password).
4. Connect > Drivers: copy the connection string and add /securelan before the "?".

## 2. Push to GitHub
Upload this folder to a new repository. Never upload .env or certificate files.

## 3. Import in Vercel
Add New > Project > choose the repository. Keep Root Directory as the project root.
Add these Environment Variables, then Deploy:

    MONGO_URI        your Atlas connection string
    JWT_SECRET       long random text
    JWT_EXPIRES_IN   1h
    AES_SECRET       64 hex characters

Generate secrets (run twice, once for each):

    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

Never change AES_SECRET later, or uploaded files cannot be decrypted.

## 4. Check
Open https://your-site.vercel.app/api/health, then register, upload, download,
and try Send/Receive between two devices.

## Admin account
Register normally, then in Atlas edit your user document: role = "admin".

## Limits online
- Stored file uploads: 4 MB maximum (Vercel limits request size to 4.5 MB).
- Word/PDF conversion is off (Vercel has no LibreOffice). PDF tools still work.
- Send/Receive: a code lasts under 5 minutes. Some mobile or college networks
  block direct connections; that needs a TURN server.

## Run locally
npm install && npm install --prefix frontend
Put your .env in backend/, then: node backend/server.js
and in another terminal: npm run dev --prefix frontend
