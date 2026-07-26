import {
  auth,
  db
} from "./firebase.js";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/*
|--------------------------------------------------------------------------
| Admin configuration
|--------------------------------------------------------------------------
*/

const ADMIN_EMAIL = "ambogahawatta@gmail.com";

/*
|--------------------------------------------------------------------------
| Variables
|--------------------------------------------------------------------------
*/

let currentAdmin = null;
let ordersUnsubscribe = null;
let allOrders = [];

/*
|--------------------------------------------------------------------------
| HTML elements
|--------------------------------------------------------------------------
*/

const loginSection =
  document.getElementById("loginSection");

const adminDashboard =
  document.getElementById("adminDashboard");

const adminStatus =
  document.getElementById("adminStatus");

const logoutButton =
  document.getElementById("logoutButton");

const loginButton =
  document.getElementById("loginButton");

const emailInput =
  document.getElementById("adminEmail");

const passwordInput =
  document.getElementById("adminPassword");

const loginMessage =
  document.getElementById("loginMessage");

const orderDateFrom =
  document.getElementById("orderDateFrom");

const orderDateTo =
  document.getElementById("orderDateTo");

const orderStatusFilter =
  document.getElementById("orderStatusFilter");

const applyOrderFiltersButton =
  document.getElementById("applyOrderFilters");

const clearOrderFiltersButton =
  document.getElementById("clearOrderFilters");

const activeFilterMessage =
  document.getElementById("activeFilterMessage");

/*
|--------------------------------------------------------------------------
| Authentication state
|--------------------------------------------------------------------------
*/

onAuthStateChanged(auth, async (user) => {
  const email = user?.email?.toLowerCase();

  if (
    user &&
    email === ADMIN_EMAIL.toLowerCase()
  ) {
    currentAdmin = user;

    loginSection.style.display = "none";
    adminDashboard.style.display = "block";
    logoutButton.style.display = "inline-flex";

    adminStatus.textContent = user.email;

    startOrderListener();

    return;
  }

  currentAdmin = null;
  allOrders = [];

  loginSection.style.display = "flex";
  adminDashboard.style.display = "none";
  logoutButton.style.display = "none";

  adminStatus.textContent = "Not logged in";

  stopOrderListener();

  if (user) {
    showLoginMessage(
      "This account is not authorised to access the admin panel.",
      true
    );

    try {
      await signOut(auth);
    } catch (error) {
      console.error("Automatic logout error:", error);
    }
  }
});

/*
|--------------------------------------------------------------------------
| Admin login
|--------------------------------------------------------------------------
*/

async function adminLogin() {
  const email =
    emailInput.value.trim().toLowerCase();

  const password =
    passwordInput.value;

  clearLoginMessage();

  if (!email || !password) {
    showLoginMessage(
      "Please enter your email and password.",
      true
    );

    return;
  }

  if (email !== ADMIN_EMAIL.toLowerCase()) {
    showLoginMessage(
      "This email is not authorised as an administrator.",
      true
    );

    return;
  }

  setLoginLoading(true);

  try {
    await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    passwordInput.value = "";
  } catch (error) {
    console.error("Admin login error:", error);

    showLoginMessage(
      getReadableAuthError(error.code),
      true
    );
  } finally {
    setLoginLoading(false);
  }
}

loginButton.addEventListener(
  "click",
  adminLogin
);

passwordInput.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Enter") {
      adminLogin();
    }
  }
);

/*
|--------------------------------------------------------------------------
| Logout
|--------------------------------------------------------------------------
*/

logoutButton.addEventListener(
  "click",
  async () => {
    try {
      await signOut(auth);

      window.location.href = "index.html";
    } catch (error) {
      console.error("Logout error:", error);

      alert("Unable to log out. Please try again.");
    }
  }
);

/*
|--------------------------------------------------------------------------
| Order filter buttons
|--------------------------------------------------------------------------
*/

if (applyOrderFiltersButton) {
  applyOrderFiltersButton.addEventListener(
    "click",
    applyOrderFilters
  );
}

if (clearOrderFiltersButton) {
  clearOrderFiltersButton.addEventListener(
    "click",
    clearOrderFilters
  );
}

/*
|--------------------------------------------------------------------------
| Automatically filter when status changes
|--------------------------------------------------------------------------
*/

if (orderStatusFilter) {
  orderStatusFilter.addEventListener(
    "change",
    applyOrderFilters
  );
}

/*
|--------------------------------------------------------------------------
| Listen for orders
|--------------------------------------------------------------------------
*/

function startOrderListener() {
  stopOrderListener();

  ordersUnsubscribe = onSnapshot(
    collection(db, "orders"),

    (snapshot) => {
      allOrders = [];

      snapshot.forEach((orderDocument) => {
        allOrders.push({
          id: orderDocument.id,
          ...orderDocument.data()
        });
      });

      sortOrdersNewestFirst(allOrders);

      applyOrderFilters();
    },

    (error) => {
      console.error("Load orders error:", error);

      const ordersMessage =
        document.getElementById("ordersMessage");

      ordersMessage.textContent =
        "Unable to load orders. Check your Firestore rules.";
    }
  );
}

/*
|--------------------------------------------------------------------------
| Apply order filters
|--------------------------------------------------------------------------
*/

function applyOrderFilters() {
  const fromValue =
    orderDateFrom?.value || "";

  const toValue =
    orderDateTo?.value || "";

  const selectedStatus =
    orderStatusFilter?.value || "all";

  if (
    fromValue &&
    toValue &&
    fromValue > toValue
  ) {
    alert(
      "The From date cannot be later than the To date."
    );

    return;
  }

  let filteredOrders = [...allOrders];

  /*
  |--------------------------------------------------------------------------
  | Filter by status
  |--------------------------------------------------------------------------
  */

  if (selectedStatus !== "all") {
    filteredOrders = filteredOrders.filter(
      (order) => {
        const orderStatus =
          order.status || "Pending";

        return orderStatus === selectedStatus;
      }
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Filter by date
  |--------------------------------------------------------------------------
  */

  if (fromValue) {
    const fromDate =
      createStartOfDay(fromValue);

    filteredOrders = filteredOrders.filter(
      (order) => {
        const orderDate =
          getOrderDate(order);

        return (
          orderDate &&
          orderDate >= fromDate
        );
      }
    );
  }

  if (toValue) {
    const toDate =
      createEndOfDay(toValue);

    filteredOrders = filteredOrders.filter(
      (order) => {
        const orderDate =
          getOrderDate(order);

        return (
          orderDate &&
          orderDate <= toDate
        );
      }
    );
  }

  sortOrdersNewestFirst(filteredOrders);

  displayOrders(filteredOrders);
  displayFilterInformation(
    filteredOrders.length,
    fromValue,
    toValue,
    selectedStatus
  );
}

/*
|--------------------------------------------------------------------------
| Clear order filters
|--------------------------------------------------------------------------
*/

function clearOrderFilters() {
  if (orderDateFrom) {
    orderDateFrom.value = "";
  }

  if (orderDateTo) {
    orderDateTo.value = "";
  }

  if (orderStatusFilter) {
    orderStatusFilter.value = "all";
  }

  sortOrdersNewestFirst(allOrders);

  displayOrders(allOrders);

  if (activeFilterMessage) {
    activeFilterMessage.textContent = "";
  }
}

/*
|--------------------------------------------------------------------------
| Display active filters
|--------------------------------------------------------------------------
*/

function displayFilterInformation(
  resultCount,
  fromValue,
  toValue,
  selectedStatus
) {
  if (!activeFilterMessage) {
    return;
  }

  const filterDescriptions = [];

  if (fromValue) {
    filterDescriptions.push(
      `from ${formatFilterDate(fromValue)}`
    );
  }

  if (toValue) {
    filterDescriptions.push(
      `to ${formatFilterDate(toValue)}`
    );
  }

  if (selectedStatus !== "all") {
    filterDescriptions.push(
      `status: ${selectedStatus}`
    );
  }

  if (filterDescriptions.length === 0) {
    activeFilterMessage.textContent = "";
    return;
  }

  activeFilterMessage.textContent =
    `${resultCount} ${
      resultCount === 1 ? "order" : "orders"
    } found — ${filterDescriptions.join(", ")}`;
}

/*
|--------------------------------------------------------------------------
| Display orders
|--------------------------------------------------------------------------
*/

function displayOrders(orders) {
  const ordersContainer =
    document.getElementById("orders");

  const ordersMessage =
    document.getElementById("ordersMessage");

  const orderCount =
    document.getElementById("orderCount");

  ordersContainer.innerHTML = "";
  ordersMessage.textContent = "";

  orderCount.textContent =
    `${orders.length} ${
      orders.length === 1
        ? "order"
        : "orders"
    }`;

  if (orders.length === 0) {
    ordersMessage.textContent =
      "No orders match the selected filters.";

    return;
  }

  orders.forEach((order) => {
    const card = createOrderCard(
      order.id,
      order
    );

    ordersContainer.appendChild(card);
  });
}

/*
|--------------------------------------------------------------------------
| Create order card
|--------------------------------------------------------------------------
*/

function createOrderCard(orderId, order) {
  const orderCard =
    document.createElement("article");

  orderCard.className = "order-card";

  const items =
    Array.isArray(order.items)
      ? order.items
      : [];

  const itemsHtml = items
    .map((item) => {
      const itemName =
        escapeHtml(item.name || "Product");

      const quantity =
        Math.max(
          1,
          Number(item.quantity || 1)
        );

      const price =
        Number(item.price || 0);

      return `
        <li>
          <span>${itemName}</span>

          <span>
            ${quantity} × £${price.toFixed(2)}
          </span>
        </li>
      `;
    })
    .join("");

  const status =
    order.status || "Pending";

  const statusClass =
    String(status)
      .toLowerCase()
      .replaceAll(" ", "-");

  const customerEmail =
    escapeHtml(
      order.customerEmail ||
      order.email ||
      "No customer email"
    );

  const customerName =
    escapeHtml(
      order.customerName ||
      order.name ||
      "Customer"
    );

  const total =
    Number(order.total || 0);

  const orderDate =
    getOrderDate(order);

  const formattedOrderDate =
    orderDate
      ? orderDate.toLocaleString()
      : "Date unavailable";

  orderCard.innerHTML = `
    <div class="order-card-heading">
      <div>
        <h3>
          Order #${escapeHtml(orderId.slice(0, 8))}
        </h3>

        <p>${customerName}</p>
        <p>${customerEmail}</p>
      </div>

      <span class="status-badge ${statusClass}">
        ${escapeHtml(status)}
      </span>
    </div>

    <p class="order-date">
      <strong>Date:</strong>
      ${escapeHtml(formattedOrderDate)}
    </p>

    <ul class="order-items">
      ${
        itemsHtml ||
        "<li>No products found in this order.</li>"
      }
    </ul>

    <div class="order-footer">
      <strong class="order-total">
        Total: £${total.toFixed(2)}
      </strong>

      <div class="order-status-control">
        <label>
          Order status
        </label>

        <select class="status-select">
          ${createStatusOptions(status)}
        </select>
      </div>
    </div>
  `;

  const statusSelect =
    orderCard.querySelector(".status-select");

  statusSelect.addEventListener(
    "change",
    async () => {
      const previousStatus = status;
      const newStatus = statusSelect.value;

      statusSelect.disabled = true;

      try {
        await updateOrderStatus(
          orderId,
          newStatus
        );
      } catch (error) {
        statusSelect.value = previousStatus;
      } finally {
        statusSelect.disabled = false;
      }
    }
  );

  return orderCard;
}

/*
|--------------------------------------------------------------------------
| Create order status options
|--------------------------------------------------------------------------
*/

function createStatusOptions(currentStatus) {
  const statuses = [
    "Pending",
    "Processing",
    "Shipped",
    "Completed",
    "Cancelled"
  ];

  return statuses
    .map((status) => {
      const selected =
        status === currentStatus
          ? "selected"
          : "";

      return `
        <option
          value="${status}"
          ${selected}
        >
          ${status}
        </option>
      `;
    })
    .join("");
}

/*
|--------------------------------------------------------------------------
| Update order status
|--------------------------------------------------------------------------
*/

async function updateOrderStatus(
  orderId,
  status
) {
  if (!currentAdmin) {
    alert("Please log in as an administrator.");

    throw new Error(
      "Administrator not logged in."
    );
  }

  try {
    await updateDoc(
      doc(db, "orders", orderId),
      {
        status,
        updatedAt: serverTimestamp()
      }
    );
  } catch (error) {
    console.error(
      "Update order status error:",
      error
    );

    if (error.code === "permission-denied") {
      alert(
        "Permission denied. Check your Firestore rules."
      );
    } else {
      alert(
        "The order status could not be updated."
      );
    }

    throw error;
  }
}

/*
|--------------------------------------------------------------------------
| Convert Firestore order date to JavaScript Date
|--------------------------------------------------------------------------
*/

function getOrderDate(order) {
  if (!order.createdAt) {
    return null;
  }

  if (
    typeof order.createdAt.toDate ===
    "function"
  ) {
    return order.createdAt.toDate();
  }

  if (
    order.createdAt instanceof Date
  ) {
    return order.createdAt;
  }

  if (
    typeof order.createdAt === "string" ||
    typeof order.createdAt === "number"
  ) {
    const convertedDate =
      new Date(order.createdAt);

    if (!Number.isNaN(convertedDate.getTime())) {
      return convertedDate;
    }
  }

  return null;
}

/*
|--------------------------------------------------------------------------
| Create beginning and end of selected date
|--------------------------------------------------------------------------
*/

function createStartOfDay(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);

  date.setHours(0, 0, 0, 0);

  return date;
}

function createEndOfDay(dateValue) {
  const date = new Date(`${dateValue}T23:59:59.999`);

  date.setHours(23, 59, 59, 999);

  return date;
}

/*
|--------------------------------------------------------------------------
| Sort newest orders first
|--------------------------------------------------------------------------
*/

function sortOrdersNewestFirst(orders) {
  orders.sort((first, second) => {
    const firstDate =
      getOrderDate(first);

    const secondDate =
      getOrderDate(second);

    const firstTime =
      firstDate?.getTime() || 0;

    const secondTime =
      secondDate?.getTime() || 0;

    return secondTime - firstTime;
  });
}

/*
|--------------------------------------------------------------------------
| Format filter date
|--------------------------------------------------------------------------
*/

function formatFilterDate(dateValue) {
  const date =
    new Date(`${dateValue}T00:00:00`);

  return date.toLocaleDateString();
}

/*
|--------------------------------------------------------------------------
| Stop order listener
|--------------------------------------------------------------------------
*/

function stopOrderListener() {
  if (ordersUnsubscribe) {
    ordersUnsubscribe();
    ordersUnsubscribe = null;
  }
}

/*
|--------------------------------------------------------------------------
| Login message utilities
|--------------------------------------------------------------------------
*/

function showLoginMessage(message, isError) {
  loginMessage.textContent = message;

  loginMessage.classList.toggle(
    "error-message",
    Boolean(isError)
  );
}

function clearLoginMessage() {
  loginMessage.textContent = "";

  loginMessage.classList.remove(
    "error-message"
  );
}

function setLoginLoading(isLoading) {
  loginButton.disabled = isLoading;

  loginButton.textContent =
    isLoading
      ? "Logging in..."
      : "Login";
}

function getReadableAuthError(errorCode) {
  switch (errorCode) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";

    case "auth/invalid-credential":
      return "Incorrect admin email or password.";

    case "auth/user-disabled":
      return "This administrator account has been disabled.";

    case "auth/too-many-requests":
      return "Too many login attempts. Please try again later.";

    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";

    default:
      return "Login failed. Check your email and password.";
  }
}

/*
|--------------------------------------------------------------------------
| Security utility
|--------------------------------------------------------------------------
*/

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}