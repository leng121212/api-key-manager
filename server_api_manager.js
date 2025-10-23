const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const crypto = require('crypto'); // សម្រាប់បង្កើត Key

const app = express();
app.use(cors()); // អនុញ្ញាតឲ្យ Admin Panel របស់អ្នក ហៅមកបាន
app.use(express.json());

// --- START: Firebase Admin Initialization ---
try {
    // អាន Service Account Key ពី Environment Variable (ពេល Deploy)
    // អ្នកត្រូវយក เนื้อหาทั้งหมด ពីไฟล์ JSON ដែលបាន Download ហើយដាក់វាជា String ក្នុង Environment Variable ឈ្មោះ FIREBASE_SERVICE_ACCOUNT_JSON នៅលើ Render.com
    const serviceAccountJsonString = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!serviceAccountJsonString) {
        throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON environment variable is not set.');
    }
    const serviceAccount = JSON.parse(serviceAccountJsonString);

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
    console.log("Firebase Admin SDK Initialized Successfully.");
} catch (error) {
     console.error("!!! Firebase Admin SDK Initialization Failed:", error.message);
     // ក្នុង Production អ្នកអាចនឹងចង់ឲ្យ Server ឈប់ដំណើរការ ប្រសិនបើ Admin SDK មិនអាច Init បាន
     // process.exit(1); 
}

const db = admin.firestore();
// --- END: Firebase Admin Initialization ---

const KEY_RATE_PER_MILLION = 18; // $18 per 1 million chars

// --- Endpoint សម្រាប់ Admin Panel ហៅមក ---
app.post('/api/admin/generate-key', async (req, res) => {
    // TODO: បន្ថែមការត្រួតពិនិត្យ Admin Authentication នៅទីនេះ!
    //       (ឧ. ពិនិត្យមើលថា តើសំណើនេះ ពិតជាមកពី Admin មែនឬអត់)

    const { email, purchaseAmount } = req.body;

    if (!email || !purchaseAmount || purchaseAmount < 0.50) {
        return res.status(400).json({ error: 'Invalid input. Email and amount ($0.50 minimum) are required.' });
    }

    try {
        const characters = Math.floor((purchaseAmount / KEY_RATE_PER_MILLION) * 1000000);
        const apiKey = 'tpkey_' + crypto.randomUUID().replace(/-/g, ''); // បង្កើត Key ប្លែកមួយ (tpkey_ prefix)

        // 1. ស្វែងរក User ID ដោយផ្អែកលើ Email
        const usersRef = db.collection("users");
        const q = usersRef.where("email", "==", email);
        const userSnapshot = await q.get();

        if (userSnapshot.empty) {
             return res.status(404).json({ error: `User with email ${email} not found. Please ensure the user exists.` });
        }
        const userId = userSnapshot.docs[0].id;

        // 2. រក្សាទុក Key ថ្មី នៅក្នុង Collection 'apiKeys'
        const apiKeyRef = db.collection('apiKeys').doc(apiKey); // ប្រើ API Key ជា ID របស់ Document
        await apiKeyRef.set({
            userId: userId,
            userEmail: email,
            charactersRemaining: characters,
            totalCharacters: characters,
            purchaseAmount: purchaseAmount,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            lastUsed: null,
            isActive: true // អាចប្រើដើម្បីបិទ Key ពេលក្រោយ
        });

        console.log(`Generated API Key ${apiKey} for ${email} with ${characters} characters.`);

        // បញ្ជូន Key ត្រឡប់ទៅ Admin Panel
        res.status(200).json({ 
            apiKey: apiKey,
            email: email,
            characters: characters
        });

    } catch (error) {
        console.error("Error generating API key:", error);
        res.status(500).json({ error: 'Failed to generate API key. ' + error.message });
    }
});


// --- Endpoint សម្រាប់ my-tts-backend ហៅមកពិនិត្យ Key ---
app.post('/api/validate-key', async (req, res) => {
    // TODO: បន្ថែមការការពារ Endpoint នេះ! (ឧ. ប្រើ Secret Key)
    //       ដើម្បីឲ្យតែ my-tts-backend ទេ ដែលអាចហៅមកបាន

    const { apiKey, charactersNeeded } = req.body;

    if (!apiKey || !charactersNeeded || charactersNeeded <= 0) {
        return res.status(400).json({ isValid: false, reason: 'Invalid input. API Key and charactersNeeded > 0 are required.' });
    }

    try {
        const apiKeyRef = db.collection('apiKeys').doc(apiKey);
        const keyDoc = await apiKeyRef.get();

        if (!keyDoc.exists) {
            return res.status(401).json({ isValid: false, reason: 'API Key not found.' });
        }

        const keyData = keyDoc.data();

        if (!keyData.isActive) {
             return res.status(403).json({ isValid: false, reason: 'API Key is inactive.' });
        }

        if (keyData.charactersRemaining < charactersNeeded) {
            return res.status(403).json({ isValid: false, reason: `Insufficient characters remaining (${keyData.charactersRemaining}). Needed: ${charactersNeeded}.` });
        }

        // --- សំខាន់៖ កាត់បន្ថយ Quota ---
        await apiKeyRef.update({
            charactersRemaining: admin.firestore.FieldValue.increment(-charactersNeeded),
            lastUsed: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log(`Validated API Key ${apiKey}. Deducted ${charactersNeeded} chars. Remaining: ${keyData.charactersRemaining - charactersNeeded}`);

        res.status(200).json({ isValid: true });

    } catch (error) {
        console.error("Error validating API key:", error);
        res.status(500).json({ isValid: false, reason: 'Internal server error during validation.' });
    }
});


// ដំណើរការ Server
const PORT = process.env.PORT || 10001; // ប្រើ Port ផ្សេង ពី my-tts-backend
app.listen(PORT, () => {
    console.log(`API Key Manager server running on port ${PORT}`);
});