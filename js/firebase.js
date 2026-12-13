import { getApps, initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, GoogleAuthProvider } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyC9b6Uc06KuR6GBpJei7-0JsCbmJAsqGDI',
  authDomain: 'ncu-map-b4c9d.firebaseapp.com',
  projectId: 'ncu-map-b4c9d',
  storageBucket: 'ncu-map-b4c9d.firebasestorage.app',
  messagingSenderId: '599916345059',
  appId: '1:599916345059:web:caa9b796c67255616377d6',
  measurementId: 'G-N6JS8QJ93F'
};

export const firebaseApp = getApps()[0] || initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
