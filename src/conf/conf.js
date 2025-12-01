
const conf = {
    appwriteUrl: String(import.meta.env?.VITE_APPWRITE_URL || process.env.VITE_APPWRITE_URL),
    appwriteProjectId: String(import.meta.env?.VITE_APPWRITE_PROJECT_ID || process.env.VITE_APPWRITE_PROJECT_ID),
    appwriteDatabaseId: String(import.meta.env?.VITE_APPWRITE_DATABASE_ID || process.env.VITE_APPWRITE_DATABASE_ID),
    appwriteCollectionId: String(import.meta.env?.VITE_APPWRITE_COLLECTION_ID || process.env.VITE_APPWRITE_COLLECTION_ID),
    appwriteBucketId: String(import.meta.env?.VITE_APPWRITE_BUCKET_ID || process.env.VITE_APPWRITE_BUCKET_ID),
    // aiblogeneratorkey: String(import.meta.env?.VITE_CEREBRAS_API_KEY || process.env.VITE_CEREBRAS_API_KEY)
    MCEapikey : String(import.meta.env?.VITE_MCE_API_KEY || process.env.VITE_MCE_API_KEY)
};

export default conf;