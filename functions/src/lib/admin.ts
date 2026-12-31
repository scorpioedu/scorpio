// Shared SDK entry points for triggers and their in-memory test doubles.
// The Functions package has its own SDK installation, separate from the web app.
export { initializeApp } from "firebase-admin/app";
export { FieldValue, getFirestore } from "firebase-admin/firestore";
export { getStorage } from "firebase-admin/storage";
