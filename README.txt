Project renamed from SecureLAN to SecureFile. Copy these files over your project (same paths).

Then: cd frontend && npm run build, and restart the backend.

NOT renamed on purpose (renaming would break existing data / HTTPS):
  - database name "securelan" in backend/.env (MONGO_URI)
  - certificate files backend/certs/securelan-key.pem and securelan-cert.pem
To rename those too, change the database name AND export your old data first,
and rename the cert files together with the two lines in backend/server.js.
