import {
  auth,
  db
} from "./firebase.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/*
|--------------------------------------------------------------------------
| Admin configuration
|--------------------------------------------------------------------------
*/

const ADMIN_EMAIL =
  "ambogahawatta@gmail.com";

/*
|--------------------------------------------------------------------------
| Variables
|--------------------------------------------------------------------------
*/

let currentAdmin = null;
let productsUnsubscribe = null;

/*
|--------------------------------------------------------------------------
| HTML elements
|--------------------------------------------------------------------------
*/

const accessMessageSection =
  document.getElementById("accessMessageSection");

const accessMessage =
  document.getElementById("accessMessage");

const loginPageButton =
  document.getElementById("loginPageButton");

const productsDashboard =
  document.getElementById("productsDashboard");

const adminStatus =
  document.getElementById("adminStatus");

const logoutButton =
  document.getElementById("logoutButton");

const addProductForm =
  document.getElementById("addProductForm");

const addProductButton =
  document.getElementById("addProductButton");

const addProductMessage =
  document.getElementById("addProductMessage");

const editProductForm =
  document.getElementById("editProductForm");

const editProductPopup =
  document.getElementById("editProductPopup");

const closeEditPopupButton =
  document.getElementById("closeEditPopupButton");

const cancelEditButton =
  document.getElementById("cancelEditButton");

const saveProductButton =
  document.getElementById("saveProductButton");

const editProductMessage =
  document.getElementById("editProductMessage");

/*
|--------------------------------------------------------------------------
| Authentication state
|--------------------------------------------------------------------------
*/

onAuthStateChanged(auth, async (user) => {
  const email =
    user?.email?.toLowerCase();

  if (
    user &&
    email === ADMIN_EMAIL.toLowerCase()
  ) {
    currentAdmin = user;

    accessMessageSection.style.display = "none";
    productsDashboard.style.display = "block";
    logoutButton.style.display = "inline-flex";

    adminStatus.textContent = user.email;

    startProductListener();

    return;
  }

  currentAdmin = null;

  productsDashboard.style.display = "none";
  accessMessageSection.style.display = "flex";
  logoutButton.style.display = "none";

  adminStatus.textContent = "Not logged in";

  stopProductListener();

  if (user) {
    accessMessage.textContent =
      "This account is not authorised to manage products.";

    loginPageButton.style.display = "inline-flex";

    try {
      await signOut(auth);
    } catch (error) {
      console.error("Automatic logout error:", error);
    }

    return;
  }

  accessMessage.textContent =
    "Please log in through the admin dashboard before managing products.";

  loginPageButton.style.display = "inline-flex";
});

/*
|--------------------------------------------------------------------------
| Logout
|--------------------------------------------------------------------------
*/

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);

    window.location.href = "index.html";
  } catch (error) {
    console.error("Logout error:", error);

    alert("Unable to log out. Please try again.");
  }
});

/*
|--------------------------------------------------------------------------
| Add new product
|--------------------------------------------------------------------------
*/

addProductForm.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    clearMessage(addProductMessage);

    if (!currentAdmin) {
      showMessage(
        addProductMessage,
        "Please log in as an administrator.",
        true
      );

      return;
    }

    const productData =
      readAddProductForm();

    const validationError =
      validateProduct(productData);

    if (validationError) {
      showMessage(
        addProductMessage,
        validationError,
        true
      );

      return;
    }

    setButtonLoading(
      addProductButton,
      true,
      "Adding..."
    );

    try {
      await addDoc(
        collection(db, "products"),
        {
          ...productData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }
      );

      addProductForm.reset();

      document.getElementById("stock").value =
        "0";

      showMessage(
        addProductMessage,
        "Product added successfully.",
        false
      );
    } catch (error) {
      console.error("Add product error:", error);

      showMessage(
        addProductMessage,
        getFirestoreErrorMessage(
          error,
          "The product could not be added."
        ),
        true
      );
    } finally {
      setButtonLoading(
        addProductButton,
        false,
        "Add Product"
      );
    }
  }
);

/*
|--------------------------------------------------------------------------
| Read add-product form
|--------------------------------------------------------------------------
*/

function readAddProductForm() {
  return {
    name:
      document
        .getElementById("name")
        .value
        .trim(),

    price:
      Number(
        document
          .getElementById("price")
          .value
      ),

    image:
      document
        .getElementById("image")
        .value
        .trim(),

    description:
      document
        .getElementById("description")
        .value
        .trim(),

    category:
      document
        .getElementById("category")
        .value,

    stock:
      Number(
        document
          .getElementById("stock")
          .value
      )
  };
}

/*
|--------------------------------------------------------------------------
| Listen for products
|--------------------------------------------------------------------------
*/

function startProductListener() {
  stopProductListener();

  productsUnsubscribe = onSnapshot(
    collection(db, "products"),

    (snapshot) => {
      displayProducts(snapshot);
    },

    (error) => {
      console.error("Load products error:", error);

      const message =
        document.getElementById("productsMessage");

      message.textContent =
        getFirestoreErrorMessage(
          error,
          "Unable to load products."
        );

      message.classList.add("error-message");
    }
  );
}

/*
|--------------------------------------------------------------------------
| Display products
|--------------------------------------------------------------------------
*/

function displayProducts(snapshot) {
  const productsContainer =
    document.getElementById("adminProducts");

  const productsMessage =
    document.getElementById("productsMessage");

  const productCount =
    document.getElementById("productCount");

  productsContainer.innerHTML = "";
  productsMessage.textContent = "";
  productsMessage.classList.remove("error-message");

  productCount.textContent =
    `${snapshot.size} ${
      snapshot.size === 1
        ? "product"
        : "products"
    }`;

  if (snapshot.empty) {
    productsMessage.textContent =
      "No products have been added yet.";

    return;
  }

  const productDocuments = [];

  snapshot.forEach((productDocument) => {
    productDocuments.push(productDocument);
  });

  productDocuments.sort((first, second) => {
    const firstTime =
      first.data().createdAt?.toMillis?.() || 0;

    const secondTime =
      second.data().createdAt?.toMillis?.() || 0;

    return secondTime - firstTime;
  });

  productDocuments.forEach(
    (productDocument) => {
      const card = createProductCard(
        productDocument.id,
        productDocument.data()
      );

      productsContainer.appendChild(card);
    }
  );
}

/*
|--------------------------------------------------------------------------
| Create product card
|--------------------------------------------------------------------------
*/

function createProductCard(
  productId,
  product
) {
  const card =
    document.createElement("article");

  card.className = "admin-product-card";

  const productName =
    escapeHtml(
      product.name || "Unnamed product"
    );

  const description =
    escapeHtml(
      product.description ||
      "No description available."
    );

  const category =
    escapeHtml(
      product.category ||
      "Uncategorised"
    );

  const image =
    escapeAttribute(
      product.image || ""
    );

  const price =
    Number(product.price || 0);

  const stock =
    Number(product.stock || 0);

  const stockClass =
    stock > 0
      ? "in-stock"
      : "out-of-stock";

  const stockText =
    stock > 0
      ? `${stock} in stock`
      : "Out of stock";

  card.innerHTML = `
    <div class="admin-product-image">
      <img
        src="${image}"
        alt="${productName}"
      >
    </div>

    <div class="admin-product-details">

      <div class="product-card-labels">
        <span class="category-label">
          ${category}
        </span>

        <span class="stock-label ${stockClass}">
          ${stockText}
        </span>
      </div>

      <h3>${productName}</h3>

      <p class="product-description">
        ${description}
      </p>

      <div class="product-information">
        <strong>
          £${price.toFixed(2)}
        </strong>

        <span>
          Product ID:
          ${escapeHtml(productId.slice(0, 6))}
        </span>
      </div>

      <div class="product-actions">

        <button
          type="button"
          class="edit-btn"
        >
          Edit Product
        </button>

        <button
          type="button"
          class="delete-btn"
        >
          Delete
        </button>

      </div>
    </div>
  `;

  const productImage =
    card.querySelector("img");

  productImage.addEventListener(
    "error",
    () => {
      productImage.src =
        "https://placehold.co/600x400?text=No+Image";
    },
    {
      once: true
    }
  );

  const editButton =
    card.querySelector(".edit-btn");

  editButton.addEventListener(
    "click",
    () => {
      openEditProductPopup(
        productId,
        product
      );
    }
  );

  const deleteButton =
    card.querySelector(".delete-btn");

  deleteButton.addEventListener(
    "click",
    () => {
      deleteProduct(
        productId,
        product.name || "this product"
      );
    }
  );

  return card;
}

/*
|--------------------------------------------------------------------------
| Open edit popup
|--------------------------------------------------------------------------
*/

function openEditProductPopup(
  productId,
  product
) {
  clearMessage(editProductMessage);

  document.getElementById(
    "editProductId"
  ).value = productId;

  document.getElementById(
    "editName"
  ).value = product.name || "";

  document.getElementById(
    "editPrice"
  ).value = Number(product.price || 0);

  document.getElementById(
    "editCategory"
  ).value = product.category || "Men";

  document.getElementById(
    "editStock"
  ).value = Number(product.stock || 0);

  document.getElementById(
    "editImage"
  ).value = product.image || "";

  document.getElementById(
    "editDescription"
  ).value = product.description || "";

  editProductPopup.classList.add("visible");

  document.body.classList.add("modal-open");
}

/*
|--------------------------------------------------------------------------
| Close edit popup
|--------------------------------------------------------------------------
*/

function closeEditProductPopup() {
  editProductPopup.classList.remove("visible");

  document.body.classList.remove("modal-open");

  editProductForm.reset();

  document.getElementById(
    "editProductId"
  ).value = "";

  clearMessage(editProductMessage);
}

closeEditPopupButton.addEventListener(
  "click",
  closeEditProductPopup
);

cancelEditButton.addEventListener(
  "click",
  closeEditProductPopup
);

editProductPopup.addEventListener(
  "click",
  (event) => {
    if (event.target === editProductPopup) {
      closeEditProductPopup();
    }
  }
);

document.addEventListener(
  "keydown",
  (event) => {
    if (
      event.key === "Escape" &&
      editProductPopup.classList.contains(
        "visible"
      )
    ) {
      closeEditProductPopup();
    }
  }
);

/*
|--------------------------------------------------------------------------
| Save edited product
|--------------------------------------------------------------------------
*/

editProductForm.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    clearMessage(editProductMessage);

    if (!currentAdmin) {
      showMessage(
        editProductMessage,
        "Please log in as an administrator.",
        true
      );

      return;
    }

    const productId =
      document
        .getElementById("editProductId")
        .value;

    const productData = {
      name:
        document
          .getElementById("editName")
          .value
          .trim(),

      price:
        Number(
          document
            .getElementById("editPrice")
            .value
        ),

      category:
        document
          .getElementById("editCategory")
          .value,

      stock:
        Number(
          document
            .getElementById("editStock")
            .value
        ),

      image:
        document
          .getElementById("editImage")
          .value
          .trim(),

      description:
        document
          .getElementById("editDescription")
          .value
          .trim()
    };

    if (!productId) {
      showMessage(
        editProductMessage,
        "The selected product could not be identified.",
        true
      );

      return;
    }

    const validationError =
      validateProduct(productData);

    if (validationError) {
      showMessage(
        editProductMessage,
        validationError,
        true
      );

      return;
    }

    setButtonLoading(
      saveProductButton,
      true,
      "Saving..."
    );

    try {
      await updateDoc(
        doc(db, "products", productId),
        {
          ...productData,
          updatedAt: serverTimestamp()
        }
      );

      closeEditProductPopup();

      alert("Product updated successfully.");
    } catch (error) {
      console.error("Update product error:", error);

      showMessage(
        editProductMessage,
        getFirestoreErrorMessage(
          error,
          "The product could not be updated."
        ),
        true
      );
    } finally {
      setButtonLoading(
        saveProductButton,
        false,
        "Save Changes"
      );
    }
  }
);

/*
|--------------------------------------------------------------------------
| Delete product
|--------------------------------------------------------------------------
*/

async function deleteProduct(
  productId,
  productName
) {
  if (!currentAdmin) {
    alert("Please log in as an administrator.");

    return;
  }

  const confirmed =
    window.confirm(
      `Are you sure you want to delete "${productName}"?\n\n` +
      "This action cannot be undone."
    );

  if (!confirmed) {
    return;
  }

  try {
    await deleteDoc(
      doc(db, "products", productId)
    );

    alert("Product deleted successfully.");
  } catch (error) {
    console.error("Delete product error:", error);

    alert(
      getFirestoreErrorMessage(
        error,
        "The product could not be deleted."
      )
    );
  }
}

/*
|--------------------------------------------------------------------------
| Product validation
|--------------------------------------------------------------------------
*/

function validateProduct(product) {
  if (!product.name) {
    return "Please enter the product name.";
  }

  if (
    !Number.isFinite(product.price) ||
    product.price < 0
  ) {
    return "Please enter a valid product price.";
  }

  if (!product.image) {
    return "Please enter a product image URL.";
  }

  if (!isValidUrl(product.image)) {
    return "Please enter a valid image URL.";
  }

  if (!product.description) {
    return "Please enter a product description.";
  }

  if (!product.category) {
    return "Please select a product category.";
  }

  if (
    !Number.isInteger(product.stock) ||
    product.stock < 0
  ) {
    return "Stock must be a whole number of zero or more.";
  }

  return "";
}

function isValidUrl(value) {
  try {
    const url = new URL(value);

    return (
      url.protocol === "http:" ||
      url.protocol === "https:"
    );
  } catch {
    return false;
  }
}

/*
|--------------------------------------------------------------------------
| Stop product listener
|--------------------------------------------------------------------------
*/

function stopProductListener() {
  if (productsUnsubscribe) {
    productsUnsubscribe();
    productsUnsubscribe = null;
  }
}

/*
|--------------------------------------------------------------------------
| Message utilities
|--------------------------------------------------------------------------
*/

function showMessage(
  element,
  message,
  isError
) {
  element.textContent = message;

  element.classList.toggle(
    "error-message",
    Boolean(isError)
  );

  element.classList.toggle(
    "success-message",
    !isError
  );
}

function clearMessage(element) {
  element.textContent = "";

  element.classList.remove(
    "error-message",
    "success-message"
  );
}

function setButtonLoading(
  button,
  isLoading,
  loadingText
) {
  button.disabled = isLoading;

  if (isLoading) {
    button.dataset.originalText =
      button.textContent;

    button.textContent = loadingText;

    return;
  }

  button.textContent =
    button.dataset.originalText ||
    loadingText;
}

/*
|--------------------------------------------------------------------------
| Firestore error utility
|--------------------------------------------------------------------------
*/

function getFirestoreErrorMessage(
  error,
  defaultMessage
) {
  if (error.code === "permission-denied") {
    return (
      "Permission denied. Check your Firestore rules " +
      "and administrator login."
    );
  }

  if (error.code === "unavailable") {
    return (
      "Firebase is temporarily unavailable. " +
      "Please check your internet connection."
    );
  }

  return defaultMessage;
}

/*
|--------------------------------------------------------------------------
| Security utilities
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

function escapeAttribute(value) {
  return escapeHtml(value);
}