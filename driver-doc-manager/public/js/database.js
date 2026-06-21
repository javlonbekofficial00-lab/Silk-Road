// SILK ROAD SAFETY - Secure Client-side Encrypted Database Layer
const DB_KEYS = {
  ENCRYPTED_DATA: 'silk_road_safety_encrypted_db'
};

// Safe wrapper for localStorage and sessionStorage to prevent security error crashes under file://
const safeStorage = {
  memoryStore: {},
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return safeStorage.memoryStore[key] || null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      safeStorage.memoryStore[key] = value;
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      delete safeStorage.memoryStore[key];
    }
  }
};

const safeSession = {
  memoryStore: {},
  getItem: (key) => {
    try {
      return sessionStorage.getItem(key);
    } catch (e) {
      return safeSession.memoryStore[key] || null;
    }
  },
  setItem: (key, value) => {
    try {
      sessionStorage.setItem(key, value);
    } catch (e) {
      safeSession.memoryStore[key] = value;
    }
  },
  removeItem: (key) => {
    try {
      sessionStorage.removeItem(key);
    } catch (e) {
      delete safeSession.memoryStore[key];
    }
  }
};

// Cryptographic helpers using browser Web Crypto API
async function deriveKey(password, salt) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits", "deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

// Helper for binary to base64
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

// Fallback dynamic autokey-XOR cipher for non-secure contexts (e.g. file://)
function fallbackEncrypt(data, password) {
  const jsonStr = JSON.stringify(data);
  let key = password;
  let result = '';
  for (let i = 0; i < jsonStr.length; i++) {
    const kChar = key.charCodeAt(i % key.length);
    const c = jsonStr.charCodeAt(i) ^ kChar;
    result += String.fromCharCode(c);
    key = key.substring(1) + String.fromCharCode((kChar + c) % 256);
  }
  return "FALLBACK:" + btoa(unescape(encodeURIComponent(result)));
}

function fallbackDecrypt(cipherText, password) {
  const base64 = cipherText.substring(9);
  const jsonStr = decodeURIComponent(escape(atob(base64)));
  let key = password;
  let result = '';
  for (let i = 0; i < jsonStr.length; i++) {
    const kChar = key.charCodeAt(i % key.length);
    const c = jsonStr.charCodeAt(i);
    const p = c ^ kChar;
    result += String.fromCharCode(p);
    key = key.substring(1) + String.fromCharCode((kChar + c) % 256);
  }
  return JSON.parse(result);
}

async function encryptData(data, password) {
  // If SubtleCrypto is not supported, use fallback
  if (!window.crypto || !window.crypto.subtle) {
    return fallbackEncrypt(data, password);
  }
  
  try {
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    
    const encrypted = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: iv
      },
      key,
      enc.encode(JSON.stringify(data))
    );

    const encryptedArray = new Uint8Array(encrypted);
    const combined = new Uint8Array(salt.length + iv.length + encryptedArray.length);
    combined.set(salt, 0);
    combined.set(iv, salt.length);
    combined.set(encryptedArray, salt.length + iv.length);
    
    return "AESGCM:" + arrayBufferToBase64(combined.buffer);
  } catch (e) {
    // If native fails, use fallback
    return fallbackEncrypt(data, password);
  }
}

async function decryptData(cipherTextBase64, password) {
  if (cipherTextBase64.startsWith("FALLBACK:")) {
    return fallbackDecrypt(cipherTextBase64, password);
  }
  
  let cleanCipher = cipherTextBase64;
  if (cipherTextBase64.startsWith("AESGCM:")) {
    cleanCipher = cipherTextBase64.substring(7);
  }
  
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error("Ushbu ma'lumotlar bazasi AES-GCM shifrlangan. Iltimos brauzerda http://localhost:3000/ manzilini oching.");
  }
  
  try {
    const buffer = base64ToArrayBuffer(cleanCipher);
    const bytes = new Uint8Array(buffer);
    
    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const encryptedData = bytes.slice(28);
    
    const key = await deriveKey(password, salt);
    
    const decrypted = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv
      },
      key,
      encryptedData
    );
    
    const dec = new TextDecoder();
    return JSON.parse(dec.decode(decrypted));
  } catch (e) {
    throw new Error("Noto'g'ri xavfsizlik kodi! Kirish taqiqlandi.");
  }
}

// Generate full initial database
function createDefaultDatabase() {
  // Reference date: 2026-06-21
  return {
    companies: [
      "SILK ROAD SAFETY",
      "Apex Logistics LLC",
      "Globex Transport"
    ],
    drivers: [
      {
        id: "d_1",
        name: "Davron Karimov",
        phone: "+998 90 123 45 67",
        email: "d.karimov@silkroad.com",
        company: "SILK ROAD SAFETY",
        truckNumber: "Truck 707",
        hiringDate: "2026-01-10",
        documents: {
          cdl: { name: "CDL (Commercial driver licences)", number: "DL908234", expiryDate: "2026-07-05", status: "Mavjud" }, // Warning (14 days left)
          truck_registration: { name: "1. Truck Registration (IRP Cab Card)", number: "REG-77211", expiryDate: "2026-10-12", status: "Mavjud" }, // Active
          medical_certificate: { name: "12. Medical Examiners Certificate", number: "MED-00213", expiryDate: "2026-05-15", status: "Mavjud" }, // Expired
          annual_inspection: { name: "9. Truck Annual Inspection", number: "INSP-44321", expiryDate: "2026-07-20", status: "Mavjud" }, // Warning (~29 days left)
          
          coi: { name: "2. Certificate of Insurance (bobtail and cargo)", number: "COI-552", expiryDate: "", status: "Mavjud" },
          ifta: { name: "3. IFTA Certificate/License", number: "IFTA-992", expiryDate: "2026-12-31", status: "Mavjud" },
          mc_authority: { name: "4. MC Authority", number: "MC-11029", expiryDate: "", status: "Mavjud" },
          kyu: { name: "5. Kentucky License (KYU)", number: "KYU-9921", expiryDate: "", status: "Mavjud" },
          ny_hut: { name: "6. New York HUT Permit", number: "NYH-092", expiryDate: "2026-08-01", status: "Mavjud" },
          nm_permit: { name: "7. New Mexico Permit", number: "NMP-223", expiryDate: "", status: "Mavjud" },
          ct_permit: { name: "8. CT Permit", number: "CTP-441", expiryDate: "", status: "Mavjud" },
          lease_agreement: { name: "10. Lease Agreement (If it is available)", number: "L-9082", expiryDate: "", status: "Mavjud" },
          drug_test: { name: "11. Drug Test Receipt/Result", number: "DT-112", expiryDate: "2027-01-15", status: "Mavjud" },
          eld_manual: { name: "13. US Fast ELD Manual", number: "ELD-V1", expiryDate: "", status: "Mavjud" },
          accident_kit: { name: "14. Accident Kit, Report", number: "KIT-9", expiryDate: "", status: "Mavjud" },
          trailer_receipt: { name: "15. Empty Trailer Delivery Receipt", number: "ETR-202", expiryDate: "", status: "Kutilmoqda" },
          dvir: { name: "16. Driver's Daily Vehicle Inspection Report", number: "DVIR-882", expiryDate: "", status: "Mavjud" },
          paper_log: { name: "17. Paper Log Book", number: "PLB-11", expiryDate: "", status: "Kutilmoqda" }
        }
      },
      {
        id: "d_2",
        name: "John Smith",
        phone: "+1 312 555 0199",
        email: "jsmith@silkroad.com",
        company: "SILK ROAD SAFETY",
        truckNumber: "Truck 101",
        hiringDate: "2025-11-15",
        documents: {
          cdl: { name: "CDL (Commercial driver licences)", number: "CDL-IL-9982", expiryDate: "2026-06-15", status: "Mavjud" }, // Expired
          truck_registration: { name: "1. Truck Registration (IRP Cab Card)", number: "REG-IL-0021", expiryDate: "2026-11-20", status: "Mavjud" }, // Active
          medical_certificate: { name: "12. Medical Examiners Certificate", number: "MED-IL-2211", expiryDate: "2026-07-18", status: "Mavjud" }, // Warning (~27 days left)
          annual_inspection: { name: "9. Truck Annual Inspection", number: "INSP-IL-8871", expiryDate: "2026-12-05", status: "Mavjud" }, // Active
          
          coi: { name: "2. Certificate of Insurance (bobtail and cargo)", number: "", expiryDate: "", status: "Kutilmoqda" },
          ifta: { name: "3. IFTA Certificate/License", number: "", expiryDate: "", status: "Mavjud emas" },
          mc_authority: { name: "4. MC Authority", number: "MC-9908", expiryDate: "", status: "Mavjud" },
          kyu: { name: "5. Kentucky License (KYU)", number: "", expiryDate: "", status: "Mavjud emas" },
          ny_hut: { name: "6. New York HUT Permit", number: "", expiryDate: "", status: "Mavjud emas" },
          nm_permit: { name: "7. New Mexico Permit", number: "", expiryDate: "", status: "Mavjud emas" },
          ct_permit: { name: "8. CT Permit", number: "", expiryDate: "", status: "Mavjud emas" },
          lease_agreement: { name: "10. Lease Agreement (If it is available)", number: "", expiryDate: "", status: "Mavjud emas" },
          drug_test: { name: "11. Drug Test Receipt/Result", number: "DT-US-991", expiryDate: "2026-08-10", status: "Mavjud" },
          eld_manual: { name: "13. US Fast ELD Manual", number: "ELD-V1", expiryDate: "", status: "Mavjud" },
          accident_kit: { name: "14. Accident Kit, Report", number: "", expiryDate: "", status: "Mavjud emas" },
          trailer_receipt: { name: "15. Empty Trailer Delivery Receipt", number: "", expiryDate: "", status: "Kutilmoqda" },
          dvir: { name: "16. Driver's Daily Vehicle Inspection Report", number: "", expiryDate: "", status: "Kutilmoqda" },
          paper_log: { name: "17. Paper Log Book", number: "", expiryDate: "", status: "Mavjud emas" }
        }
      }
    ]
  };
}

// Simulated Network Delay helper
const delay = (ms = 200) => new Promise(resolve => setTimeout(resolve, ms));

const api = {
  // Login method: Verifies access code and loads the database
  login: async (accessCode) => {
    await delay(300);
    const cleanCode = accessCode.trim();
    
    if (!cleanCode) {
      throw new Error("Iltimos, xavfsizlik kodini kiriting!");
    }
    
    const cipherText = localStorage.getItem(DB_KEYS.ENCRYPTED_DATA);
    
    if (!cipherText) {
      // First-time load: Initialize database with this access code
      const defaultDb = createDefaultDatabase();
      const encrypted = await encryptData(defaultDb, cleanCode);
      localStorage.setItem(DB_KEYS.ENCRYPTED_DATA, encrypted);
      return { success: true, code: cleanCode, isFirstTime: true };
    }
    
    try {
      // Attempt to decrypt existing database to verify password
      await decryptData(cipherText, cleanCode);
      return { success: true, code: cleanCode, isFirstTime: false };
    } catch (e) {
      throw new Error("Noto'g'ri xavfsizlik kodi! Kirish taqiqlandi.");
    }
  },

  // Get entire DB content
  getDatabase: async (sessionCode) => {
    const cipherText = localStorage.getItem(DB_KEYS.ENCRYPTED_DATA);
    if (!cipherText) {
      throw new Error("Ma'lumotlar bazasi topilmadi. Tizimga qayta kiring.");
    }
    return await decryptData(cipherText, sessionCode);
  },

  // Save DB content after updates
  saveDatabase: async (sessionCode, data) => {
    const encrypted = await encryptData(data, sessionCode);
    localStorage.setItem(DB_KEYS.ENCRYPTED_DATA, encrypted);
    return true;
  },

  // Get all drivers list
  getDrivers: async (sessionCode) => {
    await delay(150);
    const dbData = await api.getDatabase(sessionCode);
    return dbData.drivers || [];
  },

  // Get all companies list
  getCompanies: async (sessionCode) => {
    await delay(100);
    const dbData = await api.getDatabase(sessionCode);
    return dbData.companies || [];
  },

  // Add a new driver
  addDriver: async (sessionCode, driverData) => {
    await delay(250);
    const dbData = await api.getDatabase(sessionCode);
    
    const newId = "d_" + Date.now();
    const newDriver = {
      id: newId,
      name: driverData.name,
      phone: driverData.phone || "",
      email: driverData.email || "",
      company: driverData.company || "SILK ROAD SAFETY",
      truckNumber: driverData.truckNumber || "",
      hiringDate: driverData.hiringDate || new Date().toISOString().split('T')[0],
      documents: driverData.documents
    };

    dbData.drivers.push(newDriver);
    await api.saveDatabase(sessionCode, dbData);
    return { success: true, driver: newDriver };
  },

  // Update an existing driver
  updateDriver: async (sessionCode, driverId, updatedDriverData) => {
    await delay(250);
    const dbData = await api.getDatabase(sessionCode);
    const index = dbData.drivers.findIndex(d => d.id === driverId);
    
    if (index === -1) {
      throw new Error("Haydovchi topilmadi!");
    }

    dbData.drivers[index] = {
      ...dbData.drivers[index],
      name: updatedDriverData.name,
      phone: updatedDriverData.phone,
      email: updatedDriverData.email,
      company: updatedDriverData.company,
      truckNumber: updatedDriverData.truckNumber,
      hiringDate: updatedDriverData.hiringDate,
      documents: updatedDriverData.documents
    };

    await api.saveDatabase(sessionCode, dbData);
    return { success: true, driver: dbData.drivers[index] };
  },

  // Delete a driver
  deleteDriver: async (sessionCode, driverId) => {
    await delay(150);
    const dbData = await api.getDatabase(sessionCode);
    dbData.drivers = dbData.drivers.filter(d => d.id !== driverId);
    await api.saveDatabase(sessionCode, dbData);
    return { success: true };
  },

  // Add a new company
  addCompany: async (sessionCode, companyName) => {
    await delay(150);
    const dbData = await api.getDatabase(sessionCode);
    
    if (dbData.companies.includes(companyName)) {
      throw new Error("Ushbu kompaniya allaqachon ro'yxatda bor!");
    }

    dbData.companies.push(companyName);
    await api.saveDatabase(sessionCode, dbData);
    return { success: true, companies: dbData.companies };
  },

  // Delete a company and all of its hired drivers
  deleteCompany: async (sessionCode, companyName) => {
    await delay(200);
    const dbData = await api.getDatabase(sessionCode);
    dbData.companies = dbData.companies.filter(c => c !== companyName);
    dbData.drivers = dbData.drivers.filter(d => d.company !== companyName);
    await api.saveDatabase(sessionCode, dbData);
    return { success: true, companies: dbData.companies };
  },

  // Rotate/Change security code
  changeAccessCode: async (currentCode, newCode) => {
    await delay(400);
    const cleanCurrent = currentCode.trim();
    const cleanNew = newCode.trim();

    if (!cleanNew) {
      throw new Error("Yangi xavfsizlik kodi bo'sh bo'lishi mumkin emas!");
    }

    const cipherText = localStorage.getItem(DB_KEYS.ENCRYPTED_DATA);
    if (!cipherText) {
      throw new Error("Ma'lumotlar bazasi topilmadi.");
    }

    try {
      // 1. Decrypt database using current code
      const currentData = await decryptData(cipherText, cleanCurrent);
      
      // 2. Encrypt using new code
      const newEncrypted = await encryptData(currentData, cleanNew);
      
      // 3. Save back to localStorage
      localStorage.setItem(DB_KEYS.ENCRYPTED_DATA, newEncrypted);
      return { success: true };
    } catch (e) {
      throw new Error("Hozirgi xavfsizlik kodi noto'g'ri!");
    }
  }
};
