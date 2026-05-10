import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAbCw_Zqp-aOch_wsFA_q_DR-1LNRc8cw8",
  authDomain: "shoe-shop-a0001.firebaseapp.com",
  projectId: "shoe-shop-a0001",
  storageBucket: "shoe-shop-a0001.firebasestorage.app",
  messagingSenderId: "136317985843",
  appId: "1:136317985843:web:c2ebdf2510ce8779542f46",
  measurementId: "G-D1W2PHKWMW"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let adminLoggedIn = false;

onAuthStateChanged(auth, user => {
  adminLoggedIn = !!user;

  if (user) {
    loadOrders();
  }
});

window.adminLogin = async function () {
  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value.trim();

  try {
    await signInWithEmailAndPassword(auth, email, password);
    alert("Admin logged in");
  } catch (error) {
    console.error(error);
    alert(error.message);
  }
};

window.logout = async function () {
  await signOut(auth);
  alert("Logged out");
};

window.addProduct = async function () {
  if (!adminLoggedIn) {
    alert("Please login as admin first");
    return;
  }

  const name = document.getElementById("name").value;
  const price = document.getElementById("price").value;
  const image = document.getElementById("image").value;
  const description = document.getElementById("description").value;

  await addDoc(collection(db, "products"), {
    name,
    price: Number(price),
    image,
    description,
    createdAt: serverTimestamp()
  });

  alert("Product added");

  document.getElementById("name").value = "";
  document.getElementById("price").value = "";
  document.getElementById("image").value = "";
  document.getElementById("description").value = "";
};

function loadOrders() {
  onSnapshot(collection(db, "orders"), snapshot => {
    const ordersDiv = document.getElementById("orders");
    ordersDiv.innerHTML = "";

    snapshot.forEach(orderDoc => {
      const order = orderDoc.data();

      const itemsHtml = order.items.map(item => {
        return `<li>${item.name} - £${item.price}</li>`;
      }).join("");

      ordersDiv.innerHTML += `
        <div class="order-card">
          <h3>Order ID: ${orderDoc.id}</h3>
          <p><strong>Customer:</strong> ${order.customerEmail}</p>
          <ul>${itemsHtml}</ul>
          <h4>Total: £${order.total}</h4>
          <p>Status: <span class="${order.status === 'Completed' ? 'completed' : 'pending'}">${order.status}</span></p>
          <button onclick="completeOrder('${orderDoc.id}')">Mark as Completed</button>
        </div>
      `;
    });
  });
}

window.completeOrder = async function (orderId) {
  await updateDoc(doc(db, "orders", orderId), {
    status: "Completed"
  });

  alert("Order updated");
};