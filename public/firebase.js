// firebase.js — استبدل القيم بإعدادات مشروعك
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged,
  signInWithPopup, GoogleAuthProvider,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signInAnonymously, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDypGd-cIYxc0AedJR1f5eCqSrpUs6GNic",
  authDomain: "soccer-3b49e.firebaseapp.com",
  projectId: "soccer-3b49e",
  storageBucket: "soccer-3b49e.firebasestorage.app",
  messagingSenderId: "444830809977",
  appId: "1:444830809977:web:11f4d7d0f633fa8b4db9a8",
  measurementId: "G-2EEYPG7BHK"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const authApi = {
  onAuthStateChanged: (cb) => onAuthStateChanged(auth, cb),
  signInGoogle: () => signInWithPopup(auth, new GoogleAuthProvider()),
  signInEmail: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
  signUpEmail: (email, pass) => createUserWithEmailAndPassword(auth, email, pass),
  signInAnon: () => signInAnonymously(auth),
  signOut: () => signOut(auth),
  updateDisplayName: (name) => updateProfile(auth.currentUser, { displayName: name }),
  getCurrentUser: () => auth.currentUser,
  async getIdToken() {
    return auth.currentUser ? await auth.currentUser.getIdToken() : null;
  }
};