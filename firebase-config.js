import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// REEMPLAZA ESTOS DATOS CON LOS DE TU PROYECTO EN FIREBASE CONSOLE
const firebaseConfig = {
  apiKey: "AIzaSyDCFGPd-VkwyBiju0vQ_etJxIa9mIZsoUg",
  authDomain: "secret-santa-b5268.firebaseapp.com",
  projectId: "secret-santa-b5268",
  storageBucket: "secret-santa-b5268.firebasestorage.app",
  messagingSenderId: "104571668617",
  appId: "1:104571668617:web:031b276d003494d8c89e58"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);