import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  getReactNativePersistence,
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';

import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp,
    query,
    orderBy,
    onSnapshot,
    CollectionReference,
    DocumentData,
} from "firebase/firestore";

// HAPUS IMPORT INI (Web SDK Storage)
// import { getStorage, ref, uploadBytes, getDownloadURL, uploadString } from "firebase/storage";

// PAKAI INI (Native SDK Storage)
import storage from '@react-native-firebase/storage';

const firebaseConfig = {
    apiKey: "AIzaSyBVloqxr1NXTxYDktI9msetyABsrX206-w",
    authDomain: "chatapp-31727.firebaseapp.com",
    projectId: "chatapp-31727",
    storageBucket: "chatapp-31727.firebasestorage.app",
    messagingSenderId: "556896121564",
    appId: "1:556896121564:android:a5be7e6afcd3b3ac34fa19"
};

const app = initializeApp(firebaseConfig);

// Setup Auth dengan AsyncStorage
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(ReactNativeAsyncStorage)
});

// Setup Database
const db = getFirestore(app);

export const messagesCollection = collection(db, "messages") as CollectionReference<DocumentData>;

export {
    auth,
    db,
    storage, // Export Native Storage
    collection,
    addDoc,
    serverTimestamp,
    query,
    orderBy,
    onSnapshot,
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut
};