import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Request Google Drive and User profile scopes
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/userinfo.profile');
provider.addScope('https://www.googleapis.com/auth/userinfo.email');

let isSigningIn = false;
let cachedAccessToken: string | null = null;

// Initialize auth state listener. Call this on app load.
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // Try to trigger a sign-in or wait
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Must be called from a button click or user interaction
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Auth asistanından erişim tokenı alınamadı.');
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Sign in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logout = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

// ==========================================
// Google Drive API Integration Helpers
// ==========================================

// Search or create custom folder in Google Drive
export const getOrCreateFolder = async (token: string): Promise<string> => {
  try {
    const query = encodeURIComponent("mimeType = 'application/vnd.google-apps.folder' and name = 'AI Style Replication Studio' and trashed = false");
    const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    if (!searchRes.ok) {
      throw new Error('Google Drive klasör araması başarısız oldu.');
    }
    
    const searchData = await searchRes.json();
    if (searchData.files && searchData.files.length > 0) {
      return searchData.files[0].id;
    }

    // Create folder
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: 'AI Style Replication Studio',
        mimeType: 'application/vnd.google-apps.folder'
      })
    });

    if (!createRes.ok) {
      throw new Error('Google Drive üzerinde özel klasör oluşturulamadı.');
    }

    const createData = await createRes.json();
    return createData.id;
  } catch (err) {
    console.error('getOrCreateFolder error:', err);
    throw err;
  }
};

// Upload or Update an archive file
export const uploadArchiveToDrive = async (
  token: string,
  folderId: string,
  filename: string,
  content: any,
  fileId?: string
): Promise<string> => {
  try {
    const metadata = {
      name: filename.endsWith('.json') ? filename : `${filename}.json`,
      mimeType: 'application/json',
      parents: fileId ? undefined : [folderId]
    };

    const url = fileId 
      ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
     
    const method = fileId ? 'PATCH' : 'POST';

    const boundary = '314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const body = 
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      JSON.stringify(content) +
      closeDelimiter;

    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body
    });

    if (!res.ok) {
      const errText = await res.text();
      let msg = 'Google Drive yükleme hatası.';
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.error?.message || msg;
      } catch (e) {
        msg = errText.substring(0, 150) || msg;
      }
      throw new Error(msg);
    }

    const data = await res.json();
    return data.id;
  } catch (err) {
    console.error('uploadArchiveToDrive error:', err);
    throw err;
  }
};

// List all JSON archives
export const listArchivesFromDrive = async (token: string, folderId: string): Promise<any[]> => {
  try {
    const query = encodeURIComponent(`'${folderId}' in parents and mimeType = 'application/json' and trashed = false`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,createdTime)&orderBy=createdTime desc`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const errText = await res.text();
      let msg = 'Google Drive arşivleri listelenemedi.';
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.error?.message || msg;
      } catch (e) {
        msg = errText.substring(0, 150) || msg;
      }
      throw new Error(msg);
    }

    const data = await res.json();
    return data.files || [];
  } catch (err) {
    console.error('listArchivesFromDrive error:', err);
    throw err;
  }
};

// Download single archive detail
export const downloadArchiveFromDrive = async (token: string, fileId: string): Promise<any> => {
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const errText = await res.text();
      let msg = 'Arşiv içeriği indirilemedi.';
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.error?.message || msg;
      } catch (e) {
        msg = errText.substring(0, 150) || msg;
      }
      throw new Error(msg);
    }

    return await res.json();
  } catch (err) {
    console.error('downloadArchiveFromDrive error:', err);
    throw err;
  }
};

// Delete single archive file
export const deleteArchiveFromDrive = async (token: string, fileId: string): Promise<void> => {
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status !== 204 && res.status !== 200) {
      const errText = await res.text();
      let msg = 'Arşiv silinemedi.';
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.error?.message || msg;
      } catch (e) {
        msg = errText.substring(0, 150) || msg;
      }
      throw new Error(msg);
    }
  } catch (err) {
    console.error('deleteArchiveFromDrive error:', err);
    throw err;
  }
};
