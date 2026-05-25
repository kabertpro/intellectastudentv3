import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCNH4oSr4CeqMXA3atmw71I2hFQO1SvDG0",
  authDomain: "intellectaquiz.firebaseapp.com",
  projectId: "intellectaquiz",
  storageBucket: "intellectaquiz.firebasestorage.app",
  messagingSenderId: "263197843301",
  appId: "1:263197843301:web:004d3e9da9bf09b2a44b8c"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);