// Starts a resumable upload into one Google Drive folder.
// This function can only CREATE files. There is no delete or edit route anywhere in the site.
const { OAuth2Client } = require("google-auth-library");

const MAX = 500 * 1024 * 1024;
const clean = s => String(s || "").replace(/[^\w .\-()]/g, "").trim().slice(0, 60);

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { name, type, size, from } = req.body || {};
  if (!/^(image|audio|video)\/[\w.+-]+$/.test(type || "") || !(size > 0) || size > MAX) {
    return res.status(400).json({ error: "Only photos, music and videos up to 500 MB are allowed." });
  }

  try {
    const auth = new OAuth2Client(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
    auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
    const { token } = await auth.getAccessToken();

    const fileName = `${clean(from) || "Anonymous"} - ${Date.now()} - ${clean(name) || "memory"}`;
    const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": type,
        "X-Upload-Content-Length": String(size),
        // Lets the browser send the file straight to Drive (Vercel functions cap bodies at 4.5 MB)
        Origin: req.headers.origin || `https://${req.headers.host}`,
      },
      body: JSON.stringify({ name: fileName, parents: [process.env.DRIVE_FOLDER_ID] }),
    });

    const url = r.headers.get("location");
    if (!r.ok || !url) return res.status(502).json({ error: "Google Drive would not accept the upload." });
    return res.status(200).json({ url });
  } catch (e) {
    return res.status(500).json({ error: "Upload service is not set up correctly." });
  }
};
