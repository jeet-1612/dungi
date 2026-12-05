const WA_NUMBER = "917735500660";
const DEFAULT_CATEGORIES = ["Sarees", "Kurtis", "Suits", "Dresses", "Leggings", "Bags & Accessories"];
const PRODUCT_KEY = "shreeCatalogueProductsV2";
const CATEGORY_KEY = "shreeCatalogueCategoriesV2";
const BAG_KEY = "shreeEnquiryBagV1";
const WISH_KEY = "shreeWishlistV1";

const SAMPLE_PRODUCTS = [
  {
    id: "sample-1",
    name: "Royal Banarasi Silk Zari Weaving Saree",
    category: "Sarees",
    price: 1299,
    mrp: 2499,
    code: "SC-SR101",
    status: "Available",
    description: "Fabric: Soft Art Banarasi Silk with Rich Zari Border\nLength: 5.5m Saree + 0.8m Unstitched Blouse Piece\nOccasion: Wedding, Festive & Party Wear",
    image: ""
  },
  {
    id: "sample-2",
    name: "Floral Chikankari Embroidered Cotton Kurti",
    category: "Kurtis",
    price: 599,
    mrp: 1099,
    code: "SC-KR204",
    status: "Available",
    description: "Fabric: 100% Breathable Pure Cotton\nAvailable Sizes: M, L, XL, XXL\nFit: Straight Calf-Length Daily & Office Wear",
    image: ""
  },
  {
    id: "sample-3",
    name: "Designer Anarkali Suit Set with Dupatta",
    category: "Suits",
    price: 1499,
    mrp: 2799,
    code: "SC-ST308",
    status: "Available",
    description: "Top: Georgette Flared Anarkali with Sequin Neckline\nBottom: Matching Santoon Pant\nDupatta: Nazneen Chiffon with Lace Border",
    image: ""
  },
  {
    id: "sample-4",
    name: "Georgette Ruffles Midi Party Dress",
    category: "Dresses",
    price: 849,
    mrp: 1599,
    code: "SC-DR412",
    status: "Available",
    description: "Fabric: Lightweight Flowy Georgette with Soft Crepe Lining\nSizes: S, M, L, XL\nStyle: Fit & Flare Western Ethnic Fusion",
    image: ""
  },
  {
    id: "sample-5",
    name: "4-Way Stretch Ankle Length Churidar Leggings",
    category: "Leggings",
    price: 299,
    mrp: 549,
    code: "SC-LG502",
    status: "Available",
    description: "Fabric: Combed Cotton Lycra (4-Way Stretch, Bio-Washed)\nSizes: Free Size (28 to 38 Waist)\nColours: Maroon, Black, Wine, Gold, Beige",
    image: ""
  },
  {
    id: "sample-6",
    name: "Bridal Zardozi Handcrafted Potli Clutch Bag",
    category: "Bags & Accessories",
    price: 499,
    mrp: 999,
    code: "SC-BG609",
    status: "Available",
    description: "Work: Pearl & Gold Zardozi Embroidery with Drawstring Tassels\nCapacity: Fits Smartphone, Keys & Makeup Essentials",
    image: ""
  },
  {
    id: "sample-7",
    name: "Kanjeevaram Style Festive Tissue Silk Saree",
    category: "Sarees",
    price: 1699,
    mrp: 3199,
    code: "SC-SR115",
    status: "Available",
    description: "Fabric: Lustrous Tissue Silk with Contrast Temple Pallu\nIncludes: Running Jacquard Blouse Piece",
    image: ""
  },
  {
    id: "sample-8",
    name: "Bandhani Printed Rayon Kurti & Palazzo Set",
    category: "Kurtis",
    price: 799,
    mrp: 1499,
    code: "SC-KR219",
    status: "Available",
    description: "Fabric: Heavy 14kg Rayon with Authentic Jaipuri Bandhani Print\nSizes: M, L, XL, XXL",
    image: ""
  }
];

let categories = read(CATEGORY_KEY, DEFAULT_CATEGORIES);
let products = read(PRODUCT_KEY, null);
if (!products || products.length === 0) {
  products = SAMPLE_PRODUCTS;
  localStorage.setItem(PRODUCT_KEY, JSON.stringify(products));
}
let bag = read(BAG_KEY, []);
let wishlist = read(WISH_KEY, []);

let selectedCategory = "All";
let searchTerm = "";
let sortMode = "featured";
let inStockOnly = false;
let imageData = "";

function read(k, d) {
  try {
    const x = JSON.parse(localStorage.getItem(k));
    return Array.isArray(x) ? x : d;
  } catch (e) {
    return d;
  }
}

function persist() {
  localStorage.setItem(PRODUCT_KEY, JSON.stringify(products));
  localStorage.setItem(CATEGORY_KEY, JSON.stringify(categories));
}

function persistBag() {
  localStorage.setItem(BAG_KEY, JSON.stringify(bag));
  updateBadges();
}

function persistWish() {
  localStorage.setItem(WISH_KEY, JSON.stringify(wishlist));
  updateBadges();
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function wa(msg) {
  return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg);
}

function rupees(v) {
  return "₹" + Number(v || 0).toLocaleString("en-IN");
}

function getDiscount(p) {
  const price = Number(p.price || 0);
  const mrp = Number(p.mrp || 0);
  if (mrp > price && price > 0) {
    return Math.round(((mrp - price) / mrp) * 100);
  }
  return 0;
}

function iconFor(c) {
  const s = c.toLowerCase();
  if (s.includes("saree")) return "♧";
  if (s.includes("kurti") || s.includes("suit")) return "✿";
  if (s.includes("dress")) return "♕";
  if (s.includes("legging") || s.includes("jean") || s.includes("bottom")) return "♧";
  if (s.includes("bag")) return "◇";
  if (s.includes("foot")) return "♡";
  return "✦";
}

function updateBadges() {
  const totalBagQty = bag.reduce((sum, item) => sum + item.qty, 0);
  document.getElementById("bagCount").textContent = totalBagQty;
  document.getElementById("wishCount").textContent = wishlist.length;
}

let currentSlide = 0;
const slides = document.querySelectorAll(".slide");
const dotsWrap = document.getElementById("carouselDots");

function initCarousel() {
  dotsWrap.innerHTML = Array.from(slides).map((_, i) =>
    `<button aria-label="Slide ${i + 1}" class="${i === 0 ? "active" : ""}" data-slide="${i}"></button>`
  ).join("");
  dotsWrap.querySelectorAll("button").forEach(btn => {
    btn.onclick = () => goToSlide(Number(btn.dataset.slide));
  });
  document.getElementById("prevSlide").onclick = () => goToSlide((currentSlide - 1 + slides.length) % slides.length);
  document.getElementById("nextSlide").onclick = () => goToSlide((currentSlide + 1) % slides.length);
  setInterval(() => goToSlide((currentSlide + 1) % slides.length), 5000);
}

function goToSlide(idx) {
  currentSlide = idx;
  slides.forEach((s, i) => s.classList.toggle("active", i === idx));
  dotsWrap.querySelectorAll("button").forEach((d, i) => d.classList.toggle("active", i === idx));
}

function renderCategoryOptions() {
  document.getElementById("pCategory").innerHTML = categories.map(c =>
    `<option value="${esc(c)}">${esc(c)}</option>`
  ).join("");
}

function renderTopCategoryBar() {
  const all = ["All", ...categories];
  const bar = document.getElementById("topCategoryBar");
  bar.innerHTML = all.map(c =>
    `<button class="cat-nav-item ${selectedCategory === c ? "active" : ""}" data-topcat="${esc(c)}">${esc(c)}</button>`
  ).join("");
  bar.querySelectorAll("[data-topcat]").forEach(b => b.onclick = () => {
    selectCategoryAndScroll(b.dataset.topcat);
  });
}

function renderCategoryTiles() {
  const el = document.getElementById("categoryTilesList");
  el.innerHTML = categories.map(c =>
    `<button class="category-tile ${selectedCategory === c ? "active" : ""}" data-tile="${esc(c)}">
      <span>${iconFor(c)}</span>${esc(c)}
    </button>`
  ).join("");
  el.querySelectorAll("[data-tile]").forEach(b => b.onclick = () => {
    selectCategoryAndScroll(b.dataset.tile);
  });
}

function renderFilters() {
  const el = document.getElementById("categoryFilters");
  const all = ["All", ...categories];
  el.innerHTML = all.map(c =>
    `<button class="filter ${selectedCategory === c ? "active" : ""}" data-filter="${esc(c)}">${esc(c)}</button>`
  ).join("");
  el.querySelectorAll("[data-filter]").forEach(b => b.onclick = () => {
    selectedCategory = b.dataset.filter;
    renderTopCategoryBar();
    renderCategoryTiles();
    renderFilters();
    renderProducts();
  });
}

function selectCategoryAndScroll(cat) {
  selectedCategory = cat;
  renderTopCategoryBar();
  renderCategoryTiles();
  renderFilters();
  renderProducts();
  document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
}

function getVisible() {
  let list = products.filter(p => {
    const matchCat = selectedCategory === "All" || p.category === selectedCategory;
    const matchSearch = `${p.name} ${p.category} ${p.code || ""} ${p.description || ""}`.toLowerCase().includes(searchTerm);
    const matchStock = !inStockOnly || p.status !== "Out of stock";
    return matchCat && matchSearch && matchStock;
  });

  if (sortMode === "price-low") {
    list = [...list].sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sortMode === "price-high") {
    list = [...list].sort((a, b) => Number(b.price) - Number(a.price));
  } else if (sortMode === "discount") {
    list = [...list].sort((a, b) => getDiscount(b) - getDiscount(a));
  }
  return list;
}

function renderProducts() {
  const list = getVisible();
  const grid = document.getElementById("productGrid");
  document.getElementById("productCount").textContent = `${list.length} item${list.length === 1 ? "" : "s"}`;
  document.getElementById("emptyState").hidden = !!list.length;

  grid.innerHTML = list.map(p => {
    const disc = getDiscount(p);
    const isOOS = p.status === "Out of stock";
    const isSaved = wishlist.includes(p.id);
    return `
    <article class="product-card">
      <div class="product-image" data-view="${esc(p.id)}">
        ${p.image ? `<img src="${p.image}" alt="${esc(p.name)}" loading="lazy">` : `<span class="placeholder-flower">✿</span>`}
        <span class="product-badge ${isOOS ? "oos" : ""}">${isOOS ? "Out of Stock" : (disc > 0 ? `${disc}% OFF` : "In Stock")}</span>
        <button class="wish-toggle ${isSaved ? "saved" : ""}" data-wish="${esc(p.id)}" title="Save to Wishlist">${isSaved ? "♥" : "♡"}</button>
        <div class="quick-view-hint">Tap to View Details</div>
      </div>
      <div class="product-info">
        <span class="product-category">${esc(p.category)}</span>
        <h3 data-view="${esc(p.id)}">${esc(p.name)}</h3>
        ${p.code ? `<p class="product-code">Code: ${esc(p.code)}</p>` : ""}
        <div class="price-line">
          <span class="price">${rupees(p.price)}</span>
          ${p.mrp && +p.mrp > +p.price ? `<span class="mrp">${rupees(p.mrp)}</span>` : ""}
          ${disc > 0 ? `<span class="off-tag">${disc}% off</span>` : ""}
        </div>
        <div class="card-actions">
          <button class="bag-add-btn" data-addbag="${esc(p.id)}" ${isOOS ? "disabled" : ""}>+ Add to Bag</button>
          <button class="order-btn" data-order="${esc(p.id)}" ${isOOS ? "disabled" : ""}>${isOOS ? "Sold Out" : "WhatsApp ↗"}</button>
        </div>
      </div>
    </article>`;
  }).join("");

  grid.querySelectorAll("[data-view]").forEach(el => el.onclick = () => openProductDetail(el.dataset.view));
  grid.querySelectorAll("[data-wish]").forEach(b => b.onclick = (e) => {
    e.stopPropagation();
    toggleWishlist(b.dataset.wish);
  });
  grid.querySelectorAll("[data-addbag]").forEach(b => b.onclick = () => addToBag(b.dataset.addbag));
  grid.querySelectorAll("[data-order]").forEach(b => b.onclick = () => singleWhatsAppOrder(b.dataset.order));
}

function singleWhatsAppOrder(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  const msg = `Hello SHREE COLLECTION! I would like to order / enquire about this product:\n\n` +
    `*Product:* ${p.name}\n` +
    `*Category:* ${p.category}\n` +
    `*Price:* ${rupees(p.price)}\n` +
    (p.code ? `*Code:* ${p.code}\n` : "") +
    (p.description ? `*Details:* ${p.description}\n` : "") +
    `\nPlease confirm availability and delivery details.`;
  window.open(wa(msg), "_blank", "noopener");
}

function openProductDetail(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  const disc = getDiscount(p);
  const isOOS = p.status === "Out of stock";
  document.getElementById("detailContent").innerHTML = `
    <div class="detail-img-box">
      ${p.image ? `<img src="${p.image}" alt="${esc(p.name)}">` : `<span class="placeholder-flower" style="font-size:80px">✿</span>`}
    </div>
    <div class="detail-body">
      <span class="product-category">${esc(p.category)}</span>
      <h2>${esc(p.name)}</h2>
      ${p.code ? `<p class="product-code">Product Code: <b>${esc(p.code)}</b></p>` : ""}
      <div class="price-line" style="margin:12px 0">
        <span class="price" style="font-size:24px">${rupees(p.price)}</span>
        ${p.mrp && +p.mrp > +p.price ? `<span class="mrp" style="font-size:15px">${rupees(p.mrp)}</span>` : ""}
        ${disc > 0 ? `<span class="off-tag" style="font-size:14px">(${disc}% OFF)</span>` : ""}
      </div>
      <p style="font-size:12px;color:${isOOS ? "#b42318" : "#18863d"};font-weight:700">
        ${isOOS ? "● Currently Out of Stock" : "● In Stock — Ready for WhatsApp Order"}
      </p>
      <div class="detail-desc">${esc(p.description || "Premium quality outfit from SHREE COLLECTION. Message us on WhatsApp for fabric details, available sizes, and live photos.")}</div>
      <div class="detail-btns">
        <button class="bag-add-btn" id="modalAddBag" ${isOOS ? "disabled" : ""}>+ Add to Enquiry Bag</button>
        <button class="order-btn" id="modalWaOrder" ${isOOS ? "disabled" : ""}>Enquire on WhatsApp ↗</button>
      </div>
    </div>
  `;
  document.getElementById("modalAddBag").onclick = () => { addToBag(p.id); document.getElementById("productDetailModal").hidden = true; };
  document.getElementById("modalWaOrder").onclick = () => singleWhatsAppOrder(p.id);
  document.getElementById("productDetailModal").hidden = false;
}

document.getElementById("closeDetailModal").onclick = () => document.getElementById("productDetailModal").hidden = true;
document.getElementById("productDetailModal").onclick = e => { if (e.target.id === "productDetailModal") e.currentTarget.hidden = true; };

function addToBag(id) {
  const existing = bag.find(item => item.id === id);
  if (existing) {
    existing.qty += 1;
  } else {
    bag.push({ id, qty: 1 });
  }
  persistBag();
  notify("Added to your WhatsApp Enquiry Bag");
}

function renderBagDrawer() {
  bag = bag.filter(item => products.some(p => p.id === item.id));
  persistBag();

  const container = document.getElementById("bagItemsList");
  const footer = document.getElementById("bagFooter");

  if (!bag.length) {
    footer.hidden = true;
    container.innerHTML = `<div class="empty"><span>🛍</span><h3>Your Bag is empty</h3><p>Add multiple styles to enquire together on WhatsApp.</p></div>`;
    return;
  }

  footer.hidden = false;
  let totalItems = 0;
  let totalPrice = 0;

  container.innerHTML = bag.map(item => {
    const p = products.find(x => x.id === item.id);
    totalItems += item.qty;
    totalPrice += Number(p.price || 0) * item.qty;
    return `
      <div class="drawer-item">
        <img src="${p.image || ""}" onerror="this.style.visibility='hidden'" alt="">
        <div class="drawer-item-info">
          <strong>${esc(p.name)}</strong>
          <small>${rupees(p.price)} ${p.code ? `· ${esc(p.code)}` : ""}</small>
          <div class="qty-row">
            <button class="qty-btn" data-dec="${esc(p.id)}">−</button>
            <span style="font-size:12px;font-weight:700">${item.qty}</span>
            <button class="qty-btn" data-inc="${esc(p.id)}">+</button>
            <button class="mini-btn del" style="margin-left:auto" data-rembag="${esc(p.id)}">Remove</button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  document.getElementById("bagTotalItems").textContent = totalItems;
  document.getElementById("bagTotalPrice").textContent = rupees(totalPrice);

  container.querySelectorAll("[data-inc]").forEach(b => b.onclick = () => {
    const it = bag.find(x => x.id === b.dataset.inc);
    if (it) { it.qty++; persistBag(); renderBagDrawer(); }
  });
  container.querySelectorAll("[data-dec]").forEach(b => b.onclick = () => {
    const it = bag.find(x => x.id === b.dataset.dec);
    if (it) {
      it.qty--;
      if (it.qty <= 0) bag = bag.filter(x => x.id !== b.dataset.dec);
      persistBag();
      renderBagDrawer();
    }
  });
  container.querySelectorAll("[data-rembag]").forEach(b => b.onclick = () => {
    bag = bag.filter(x => x.id !== b.dataset.rembag);
    persistBag();
    renderBagDrawer();
  });
}

document.getElementById("sendBagWhatsApp").onclick = () => {
  if (!bag.length) return;
  let total = 0;
  const lines = bag.map((item, i) => {
    const p = products.find(x => x.id === item.id);
    if (!p) return "";
    const sub = Number(p.price || 0) * item.qty;
    total += sub;
    return `${i + 1}. *${p.name}* ${p.code ? `(Code: ${p.code})` : ""}\n   Qty: ${item.qty} × ${rupees(p.price)} = ${rupees(sub)}`;
  }).filter(Boolean);

  const msg = `Hello SHREE COLLECTION! I want to enquire / place an order for these selected items:\n\n` +
    lines.join("\n\n") +
    `\n\n*Estimated Total: ${rupees(total)}*\nPlease confirm availability, sizes, and payment/delivery process.`;
  window.open(wa(msg), "_blank", "noopener");
};

document.getElementById("openBagBtn").onclick = () => { renderBagDrawer(); document.getElementById("bagDrawer").hidden = false; };
document.getElementById("closeBagDrawer").onclick = () => document.getElementById("bagDrawer").hidden = true;
document.getElementById("bagDrawer").onclick = e => { if (e.target.id === "bagDrawer") e.currentTarget.hidden = true; };

function toggleWishlist(id) {
  if (wishlist.includes(id)) {
    wishlist = wishlist.filter(x => x !== id);
    notify("Removed from Wishlist");
  } else {
    wishlist.push(id);
    notify("Saved to Wishlist ♥");
  }
  persistWish();
  renderProducts();
}

function renderWishDrawer() {
  wishlist = wishlist.filter(id => products.some(p => p.id === id));
  persistWish();
  const container = document.getElementById("wishItemsList");
  if (!wishlist.length) {
    container.innerHTML = `<div class="empty"><span>♡</span><h3>Wishlist is empty</h3><p>Tap the heart icon on any style to save it for later.</p></div>`;
    return;
  }
  container.innerHTML = wishlist.map(id => {
    const p = products.find(x => x.id === id);
    return `
      <div class="drawer-item">
        <img src="${p.image || ""}" onerror="this.style.visibility='hidden'" alt="">
        <div class="drawer-item-info">
          <strong>${esc(p.name)}</strong>
          <small>${rupees(p.price)}</small>
          <div class="qty-row">
            <button class="mini-btn" data-movebag="${esc(p.id)}">Move to Bag</button>
            <button class="mini-btn del" data-remwish="${esc(p.id)}">Remove</button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll("[data-movebag]").forEach(b => b.onclick = () => {
    addToBag(b.dataset.movebag);
    document.getElementById("wishDrawer").hidden = true;
  });
  container.querySelectorAll("[data-remwish]").forEach(b => b.onclick = () => {
    wishlist = wishlist.filter(x => x !== b.dataset.remwish);
    persistWish();
    renderWishDrawer();
    renderProducts();
  });
}

document.getElementById("openWishlistBtn").onclick = () => { renderWishDrawer(); document.getElementById("wishDrawer").hidden = false; };
document.getElementById("closeWishDrawer").onclick = () => document.getElementById("wishDrawer").hidden = true;
document.getElementById("wishDrawer").onclick = e => { if (e.target.id === "wishDrawer") e.currentTarget.hidden = true; };

document.getElementById("searchInput").oninput = e => {
  searchTerm = e.target.value.trim().toLowerCase();
  renderProducts();
};
document.getElementById("searchBtn").onclick = () => {
  document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
};
document.getElementById("sortSelect").onchange = e => {
  sortMode = e.target.value;
  renderProducts();
};
document.getElementById("inStockOnly").onchange = e => {
  inStockOnly = e.target.checked;
  renderProducts();
};
document.getElementById("resetFiltersBtn").onclick = () => {
  selectedCategory = "All";
  searchTerm = "";
  inStockOnly = false;
  document.getElementById("searchInput").value = "";
  document.getElementById("inStockOnly").checked = false;
  renderAll();
};

function renderAdminProducts() {
  const el = document.getElementById("adminProductList");
  document.getElementById("adminProductCount").textContent = products.length + " products";
  el.innerHTML = products.length ? products.map(p =>
    `<div class="admin-product">
      <img class="admin-thumb" src="${p.image || ""}" onerror="this.style.visibility='hidden'" alt="">
      <div class="admin-product-main">
        <strong>${esc(p.name)}</strong>
        <small>${esc(p.category)} · ${rupees(p.price)} ${p.mrp ? `(MRP ${rupees(p.mrp)})` : ""} · ${esc(p.status || "Available")}</small>
      </div>
      <button class="mini-btn" data-edit="${esc(p.id)}">Edit</button>
      <button class="mini-btn del" data-del="${esc(p.id)}">Delete</button>
    </div>`
  ).join("") : '<p style="font-size:12px;color:#8b7a80">No products yet. Add your first product above.</p>';
  el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => editProduct(b.dataset.edit));
  el.querySelectorAll("[data-del]").forEach(b => b.onclick = () => deleteProduct(b.dataset.del));
}

function renderAdminCategories() {
  const el = document.getElementById("adminCategoryList");
  el.innerHTML = categories.map(c =>
    `<div class="category-admin-item">
      <strong>${esc(c)}</strong>
      <small>${products.filter(p => p.category === c).length} products</small>
      <button class="mini-btn" data-rename="${esc(c)}">Rename</button>
      <button class="mini-btn del" data-remove="${esc(c)}">Delete</button>
    </div>`
  ).join("");
  el.querySelectorAll("[data-rename]").forEach(b => b.onclick = () => renameCategory(b.dataset.rename));
  el.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => removeCategory(b.dataset.remove));
}

function renderAll() {
  renderCategoryOptions();
  renderTopCategoryBar();
  renderCategoryTiles();
  renderFilters();
  renderProducts();
  renderAdminProducts();
  renderAdminCategories();
  updateBadges();
}

function notify(m) {
  const t = document.getElementById("toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2400);
}

function resetProductForm() {
  document.getElementById("productForm").reset();
  document.getElementById("editId").value = "";
  imageData = "";
  document.getElementById("saveProduct").textContent = "Save Product";
  document.getElementById("formHeading").textContent = "Add a product";
  document.getElementById("cancelEdit").hidden = true;
}

function editProduct(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  document.getElementById("editId").value = p.id;
  document.getElementById("pName").value = p.name;
  document.getElementById("pCategory").value = p.category;
  document.getElementById("pPrice").value = p.price;
  document.getElementById("pMrp").value = p.mrp || "";
  document.getElementById("pCode").value = p.code || "";
  document.getElementById("pStatus").value = p.status || "Available";
  document.getElementById("pDescription").value = p.description || "";
  imageData = p.image || "";
  document.getElementById("saveProduct").textContent = "Update Product";
  document.getElementById("formHeading").textContent = "Edit product";
  document.getElementById("cancelEdit").hidden = false;
  document.querySelector(".admin").scrollTo({ top: 0, behavior: "smooth" });
}

function deleteProduct(id) {
  const p = products.find(x => x.id === id);
  if (!p || !confirm(`Delete ${p.name}?`)) return;
  products = products.filter(x => x.id !== id);
  persist();
  renderAll();
  notify("Product deleted");
}

function renameCategory(old) {
  const next = prompt("Enter the new category name:", old);
  if (next === null) return;
  const name = next.trim();
  if (!name) return notify("Category name cannot be empty");
  if (categories.some(c => c.toLowerCase() === name.toLowerCase() && c !== old)) return notify("This category already exists");
  categories = categories.map(c => c === old ? name : c);
  products = products.map(p => p.category === old ? { ...p, category: name } : p);
  persist();
  renderAll();
  notify("Category renamed");
}

function removeCategory(c) {
  const used = products.some(p => p.category === c);
  if (used) return alert("This category has products. Move or delete those products first, then delete the category.");
  if (!confirm(`Delete category "${c}"?`)) return;
  categories = categories.filter(x => x !== c);
  if (selectedCategory === c) selectedCategory = "All";
  persist();
  renderAll();
  notify("Category deleted");
}

document.getElementById("productForm").onsubmit = e => {
  e.preventDefault();
  const id = document.getElementById("editId").value;
  const old = products.find(p => p.id === id);
  const p = {
    id: id || "prod" + Date.now(),
    name: document.getElementById("pName").value.trim(),
    category: document.getElementById("pCategory").value,
    price: +document.getElementById("pPrice").value,
    mrp: +document.getElementById("pMrp").value || "",
    code: document.getElementById("pCode").value.trim(),
    status: document.getElementById("pStatus").value,
    description: document.getElementById("pDescription").value.trim(),
    image: imageData || (old?.image || "")
  };
  if (old) products = products.map(x => x.id === id ? p : x);
  else products.unshift(p);
  try {
    persist();
  } catch (err) {
    return notify("Browser storage is full. Try a smaller photo.");
  }
  resetProductForm();
  renderAll();
  notify(old ? "Product updated" : "Product added");
};

document.getElementById("pImage").onchange = e => {
  const f = e.target.files?.[0];
  if (!f) return;
  if (f.size > 1.5 * 1024 * 1024) {
    e.target.value = "";
    return notify("Choose a photo under 1.5 MB");
  }
  const r = new FileReader();
  r.onload = () => imageData = r.result;
  r.readAsDataURL(f);
};

document.getElementById("cancelEdit").onclick = resetProductForm;

document.getElementById("categoryForm").onsubmit = e => {
  e.preventDefault();
  const inp = document.getElementById("newCategory");
  const name = inp.value.trim();
  if (!name) return;
  if (categories.some(c => c.toLowerCase() === name.toLowerCase())) return notify("Category already exists");
  categories.push(name);
  persist();
  inp.value = "";
  renderAll();
  notify("New category added");
};

document.querySelectorAll(".tab").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === b));
  ["products", "categories", "billing", "inventory"].forEach(k => {
    const el = document.getElementById(k + "Tab");
    if (el) el.hidden = b.dataset.tab !== k;
  });
  if (b.dataset.tab === "billing" || b.dataset.tab === "inventory") {
    const frame = document.querySelector("#" + b.dataset.tab + "Tab iframe");
    if (frame && frame.getAttribute("src") === "about:blank") frame.src = frame.dataset.src;
  }
});

const ADMIN_PASSWORD = "0740";
document.getElementById("adminOpen").onclick = () => {
  document.getElementById("adminLogin").hidden = false;
  document.getElementById("adminPassword").value = "";
  document.getElementById("loginError").hidden = true;
  setTimeout(() => document.getElementById("adminPassword").focus(), 50);
};

document.getElementById("adminLoginForm").onsubmit = e => {
  e.preventDefault();
  const entered = document.getElementById("adminPassword").value;
  if (entered === ADMIN_PASSWORD) {
    sessionStorage.setItem("slcAdminAuthenticated", "1");
    document.getElementById("adminLogin").hidden = true;
    document.getElementById("adminModal").hidden = false;
    renderAll();
  } else {
    document.getElementById("loginError").hidden = false;
    document.getElementById("adminPassword").value = "";
    document.getElementById("adminPassword").focus();
  }
};

document.getElementById("loginCancel").onclick = () => document.getElementById("adminLogin").hidden = true;
document.getElementById("adminLogin").onclick = e => { if (e.target.id === "adminLogin") e.currentTarget.hidden = true; };
document.getElementById("adminClose").onclick = () => {
  document.getElementById("adminModal").hidden = true;
  sessionStorage.removeItem("slcAdminAuthenticated");
};
document.getElementById("clearCatalogue").onclick = () => {
  if (confirm("Delete all products from this browser?")) {
    products = [];
    persist();
    resetProductForm();
    renderAll();
    notify("Products cleared");
  }
};

const generalMsg = "Hello SHREE COLLECTION! Please share your latest collection and ordering details.";
["navWhatsApp", "bannerWhatsApp", "storyWhatsApp", "footerWhatsApp"].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.href = wa(generalMsg);
});

document.getElementById("year").textContent = new Date().getFullYear();
initCarousel();
renderAll();

if (new URLSearchParams(location.search).get("adminRequired") === "1") {
  history.replaceState({}, "", location.pathname);
  document.getElementById("adminOpen").click();
}
