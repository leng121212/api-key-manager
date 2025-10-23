const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const crypto = require('crypto'); 
const fs = require('fs'); // *** បន្ថែមบรรทัดនេះ ***

const app = express();
app.use(cors()); 
app.use(express.json());

// --- START: Firebase Admin Initialization (Using Secret File) ---
try {
    // *** កែសម្រួល៖ អានពី Secret File Path ***
    // ត្រូវប្រាកដថា Path នេះ គឺដូចគ្នាទៅនឹង "Filename / Mount Path" ដែលអ្នកបានដាក់ក្នុង Render
    const serviceAccountPath = '/etc/secrets/firebase_key.json'; 

    if (!fs.existsSync(serviceAccountPath)) {
        throw new Error(`Firebase Secret file not found at: ${serviceAccountPath}. Check Render Secret File path.`);
    }
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    // *** ចប់ការកែសម្រួល ***

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
    console.log("Firebase Admin SDK Initialized Successfully from Secret File.");
} catch (error) {
     console.error("!!! Firebase Admin SDK Initialization Failed:", error.message);
     // process.exit(1); 
}

const db = admin.firestore();
// --- END: Firebase Admin Initialization ---

// ... (Rest of your server_api_manager.js code remains the same) ...

// Endpoint សម្រាប់ Admin Panel ហៅមក
app.post('/api/admin/generate-key', async (req, res) => {
    // ... (Your generate key logic) ...
});


// Endpoint សម្រាប់ my-tts-backend ហៅមកពិនិត្យ Key
app.post('/api/validate-key', async (req, res) => {
    // ... (Your validate key logic) ...
});


// ដំណើរការ Server
const PORT = process.env.PORT || 10001; 
app.listen(PORT, () => {
    console.log(`API Key Manager server running on port ${PORT}`);
});
