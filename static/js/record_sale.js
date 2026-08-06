const API_BASE = '/api';

let productsList       = [];
let filteredProducts   = [];
let paymentMethodsList = [];
let paybillsList       = [];
let cart               = [];

// ── INIT ──
document.addEventListener('DOMContentLoaded', loadData);

async function loadData() {
    try {
        // Products
        const productsRes = await fetch(`${API_BASE}/products`);
        productsList = await productsRes.json();
        filteredProducts = [...productsList];

        // Category select
        const cats = [...new Set(productsList.map(p => p.category))].sort();
        const catSelect = document.getElementById('categorySearch');
        catSelect.innerHTML = '<option value="">-- All Categories --</option>';
        cats.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            catSelect.appendChild(opt);
        });

        rebuildProductDatalist(productsList);

        // Payment methods
        const methodsRes = await fetch(`${API_BASE}/payment-methods`);
        paymentMethodsList = await methodsRes.json();
        const methodSelect = document.getElementById('paymentMethod');
        methodSelect.innerHTML = '<option value="">-- Select payment method --</option>';
        paymentMethodsList.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m.payment_method_id;
            opt.textContent = m.method_name;
            opt.dataset.name = m.method_name;
            methodSelect.appendChild(opt);
        });

        // Paybills
        const paybillsRes = await fetch(`${API_BASE}/paybills`);
        paybillsList = await paybillsRes.json();

    } catch (error) {
        console.error('Error loading data:', error);
    }
}

// ── CATEGORY FILTER ──
function onCategoryFilter() {
    const cat = document.getElementById('categorySearch').value;
    filteredProducts = cat
        ? productsList.filter(p => p.category === cat)
        : [...productsList];
    document.getElementById('productSearch').value = '';
    document.getElementById('selectedProductId').value = '';
    document.getElementById('stockInfo').textContent = '';
    hideVariantSelector();
    rebuildProductDatalist(filteredProducts);
}

// ── PRODUCT DATALIST ──
function rebuildProductDatalist(list) {
    const dl = document.getElementById('productOptions');
    dl.innerHTML = '';
    list.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.product_name;
        dl.appendChild(opt);
    });
}

// ── PRODUCT SEARCH ──
async function onProductSearch() {
    const typed = document.getElementById('productSearch').value.trim();
    const match = filteredProducts.find(
        p => p.product_name.trim().toLowerCase() === typed.toLowerCase()
    );

    hideVariantSelector();

    if (match) {
        document.getElementById('selectedProductId').value = match.product_id;
        document.getElementById('stockInfo').textContent =
            `Price: KSh${parseFloat(match.selling_price).toFixed(2)}  |  Stock: ${match.quantity_in_stock}`;

        // Check if this product has variants
        try {
            const res = await fetch(`${API_BASE}/products/${match.product_id}/variants`);
            const variants = await res.json();
            if (variants.length > 0) {
                showVariantSelector(variants, match);
            }
        } catch (err) {
            console.error('Error fetching variants:', err);
        }
    } else {
        document.getElementById('selectedProductId').value = '';
        document.getElementById('stockInfo').textContent = '';
    }

    updatePreview();
}

// ── VARIANT SELECTOR ──
function showVariantSelector(variants, product) {
    const group = document.getElementById('variantGroup');
    const select = document.getElementById('variantSelect');

    select.innerHTML = '<option value="">-- Select variant --</option>';
    variants.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.variant_id;
        opt.textContent = `${v.label}  (Stock: ${v.quantity_in_stock}  |  KSh${parseFloat(v.selling_price).toFixed(2)})`;
        opt.dataset.stock        = v.quantity_in_stock;
        opt.dataset.sellingPrice = v.selling_price;
        opt.dataset.buyingPrice  = v.buying_price;
        opt.dataset.label        = v.label;
        select.appendChild(opt);
    });

    // Show a prompt so user knows to pick a variant
    document.getElementById('stockInfo').textContent =
        `${variants.length} variant(s) available — select one below to see price and stock.`;

    // Update stock info whenever a variant is chosen
    select.onchange = function() {
        const vOpt = this.options[this.selectedIndex];
        if (vOpt.value) {
            document.getElementById('stockInfo').textContent =
                `${vOpt.dataset.label}  |  Stock: ${vOpt.dataset.stock}  |  Selling: KSh${parseFloat(vOpt.dataset.sellingPrice).toFixed(2)}  |  Buying: KSh${parseFloat(vOpt.dataset.buyingPrice).toFixed(2)}`;
        } else {
            document.getElementById('stockInfo').textContent =
                `${variants.length} variant(s) available — select one below to see price and stock.`;
        }
        updatePreview();
    };

    group.style.display = 'block';
}

function hideVariantSelector() {
    const group = document.getElementById('variantGroup');
    if (group) {
        group.style.display = 'none';
        document.getElementById('variantSelect').value = '';
    }
}

// ── CART ──
function addItemToCart() {
    const productId = parseInt(document.getElementById('selectedProductId').value);
    const qty       = parseInt(document.getElementById('quantitySold').value);
    const variantSelect = document.getElementById('variantSelect');
    const variantId = variantSelect && variantSelect.value ? parseInt(variantSelect.value) : null;

    if (!productId) { showError('Please select a valid product from the list.'); return; }
    if (!qty || qty <= 0) { showError('Please enter a valid quantity.'); return; }

    const product = filteredProducts.find(p => p.product_id === productId)
                 || productsList.find(p => p.product_id === productId);
    if (!product) { showError('Product not found. Please select again.'); return; }

    const variantGroup = document.getElementById('variantGroup');
    const variantVisible = variantGroup && variantGroup.style.display !== 'none';
    if (variantVisible && !variantId) {
        showError('This product has variants. Please select a specific variant.');
        return;
    }

    let sellingPrice, buyingPrice, availableStock, displayName;

    if (variantId) {
        const vOpt = variantSelect.options[variantSelect.selectedIndex];
        sellingPrice   = parseFloat(vOpt.dataset.sellingPrice);
        buyingPrice    = parseFloat(vOpt.dataset.buyingPrice);
        availableStock = parseInt(vOpt.dataset.stock);
        displayName    = `${product.product_name} (${vOpt.dataset.label})`;
    } else {
        sellingPrice   = parseFloat(product.selling_price);
        buyingPrice    = parseFloat(product.buying_price);
        availableStock = product.quantity_in_stock;
        displayName    = product.product_name;
    }

    // ── Discount: if sell-at price entered, calculate per-item discount ──
    const sellAtRaw = document.getElementById('sellAtPrice').value;
    let sellAtPrice = sellAtRaw !== '' ? parseFloat(sellAtRaw) : null;
    let discountPerItem = 0;

    if (sellAtPrice !== null) {
        if (sellAtPrice < 0) { showError('Sell at price cannot be negative.'); return; }
        if (sellAtPrice > sellingPrice) {
            showError(`Sell at price (KSh${sellAtPrice.toFixed(2)}) is higher than the normal price (KSh${sellingPrice.toFixed(2)}). Leave blank to sell at normal price.`);
            return;
        }
        discountPerItem = sellingPrice - sellAtPrice;
    }

    const cartKey = variantId ? `v_${variantId}` : `p_${productId}`;
    const existing = cart.find(i => i.cartKey === cartKey);
    const alreadyInCart = existing ? existing.quantity : 0;
    const remaining = availableStock - alreadyInCart;

    if (qty > remaining) {
        showError(`Only ${remaining} unit(s) available for ${displayName}.`);
        return;
    }

    hideError();

    if (existing) {
        existing.quantity += qty;
        // Update discount if re-adding same item
        existing.discountPerItem = discountPerItem;
    } else {
        cart.push({
            cartKey,
            productId,
            variantId,
            name: displayName,
            sellingPrice,
            buyingPrice,
            stock: availableStock,
            quantity: qty,
            discountPerItem
        });
    }

    // Reset selectors
    document.getElementById('productSearch').value = '';
    document.getElementById('selectedProductId').value = '';
    document.getElementById('quantitySold').value = '';
    document.getElementById('sellAtPrice').value = '';
    document.getElementById('discountPreview').textContent = '';
    document.getElementById('stockInfo').textContent = '';
    hideVariantSelector();
    document.getElementById('categorySearch').value = '';
    filteredProducts = [...productsList];
    rebuildProductDatalist(productsList);

    renderCart();
    updatePreview();
}

function removeFromCart(cartKey) {
    cart = cart.filter(i => i.cartKey !== cartKey);
    renderCart();
    updatePreview();
}

function clearCart() {
    cart = [];
    renderCart();
    updatePreview();
    hideError();
    const sellAt = document.getElementById('sellAtPrice');
    if (sellAt) sellAt.value = '';
    const preview = document.getElementById('discountPreview');
    if (preview) preview.textContent = '';
}

function renderCart() {
    const cartSection = document.getElementById('cartSection');
    const cartBody    = document.getElementById('cartBody');
    if (cart.length === 0) { cartSection.style.display = 'none'; return; }

    cartSection.style.display = 'block';
    cartBody.innerHTML = '';
    cart.forEach(item => {
        const effectivePrice = item.sellingPrice - item.discountPerItem;
        const subtotal = item.quantity * effectivePrice;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.name}</td>
            <td>${item.quantity}</td>
            <td>KSh${item.sellingPrice.toFixed(2)}</td>
            <td>KSh${effectivePrice.toFixed(2)}</td>
            <td>${item.discountPerItem > 0
                ? `<span style="color:#e74c3c;">-KSh${item.discountPerItem.toFixed(2)}</span>`
                : '<span style="color:#7f8c8d;">None</span>'}</td>
            <td>KSh${subtotal.toFixed(2)}</td>
            <td><button type="button" class="danger"
                onclick="removeFromCart('${item.cartKey}')">Remove</button></td>
        `;
        cartBody.appendChild(tr);
    });
}

// ── PREVIEW ──
function updatePreview() {
    let totalRevenue = 0, totalProfit = 0, totalDiscount = 0;
    cart.forEach(item => {
        const itemDiscount = item.discountPerItem * item.quantity;
        const effectivePrice = item.sellingPrice - item.discountPerItem;
        totalRevenue  += item.quantity * effectivePrice;
        totalProfit   += item.quantity * (effectivePrice - item.buyingPrice);
        totalDiscount += itemDiscount;
    });
    document.getElementById('previewRevenue').textContent  = `KSh${totalRevenue.toFixed(2)}`;
    document.getElementById('previewProfit').textContent   = `KSh${totalProfit.toFixed(2)}`;
    const discountEl = document.getElementById('previewDiscount');
    if (discountEl) {
        discountEl.textContent = totalDiscount > 0
            ? `KSh${totalDiscount.toFixed(2)}`
            : 'None';
        discountEl.style.color = totalDiscount > 0 ? '#e74c3c' : '#7f8c8d';
    }
}

// ── PAYMENT METHOD ──
function onPaymentMethodChange() {
    const select = document.getElementById('paymentMethod');
    const opt    = select.options[select.selectedIndex];
    const paybillGroup  = document.getElementById('paybillGroup');
    const paybillSelect = document.getElementById('paybillSelect');
    const paybillHint   = document.getElementById('paybillHint');

    if (opt.dataset.name && opt.dataset.name.toLowerCase() === 'mpesa') {
        paybillGroup.style.display = 'block';
        const mpesaPaybills = paybillsList.filter(
            p => p.payment_method_id === parseInt(select.value)
        );
        paybillSelect.innerHTML = '<option value="">-- Select business number --</option>';
        if (mpesaPaybills.length === 0) {
            paybillHint.textContent = 'No business numbers configured yet.';
        } else {
            paybillHint.textContent = '';
            mpesaPaybills.forEach(p => {
                const o = document.createElement('option');
                o.value = p.paybill_id;
                o.textContent = `${p.paybill_name} (${p.paybill_number})`;
                paybillSelect.appendChild(o);
            });
        }
    } else {
        paybillGroup.style.display = 'none';
        paybillSelect.value = '';
    }
}

// ── SUBMIT ──
document.getElementById('saleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError();

    if (cart.length === 0) { showError('Please add at least one item to the sale.'); return; }

    const paymentMethodId = parseInt(document.getElementById('paymentMethod').value);
    if (!paymentMethodId) { showError('Please select a payment method.'); return; }

    const methodOpt = document.getElementById('paymentMethod');
    const selectedMethodName = methodOpt.options[methodOpt.selectedIndex].dataset.name || '';
    const paybillId = document.getElementById('paybillSelect').value
        ? parseInt(document.getElementById('paybillSelect').value) : null;

    if (selectedMethodName.toLowerCase() === 'mpesa' && !paybillId) {
        showError('Please select an Mpesa business number.');
        return;
    }

    try {
        for (const item of cart) {
            const totalDiscount = (item.discountPerItem || 0) * item.quantity;
            const body = {
                product_id:         item.productId,
                quantity_sold:      item.quantity,
                payment_method_id:  paymentMethodId,
                paybill_id:         paybillId,
                discount_amount:    totalDiscount
            };
            if (item.variantId) body.variant_id = item.variantId;

            const res = await fetch(`${API_BASE}/sales`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || `Failed to record sale for ${item.name}`);
        }

        alert('Sale recorded successfully!');
        clearCart();
        document.getElementById('paymentMethod').value = '';
        document.getElementById('paybillGroup').style.display = 'none';
        document.getElementById('categorySearch').value = '';
        filteredProducts = [...productsList];
        rebuildProductDatalist(productsList);
        loadData();

    } catch (error) {
        showError(error.message || 'Something went wrong. Please try again.');
    }
});

// ── DISCOUNT PREVIEW ──
document.addEventListener('DOMContentLoaded', () => {
    const sellAtInput = document.getElementById('sellAtPrice');
    if (sellAtInput) {
        sellAtInput.addEventListener('input', () => {
            const preview = document.getElementById('discountPreview');
            const stockInfo = document.getElementById('stockInfo');
            const sellAt = parseFloat(sellAtInput.value);
            // Try to get current normal price from stockInfo or selected variant
            const variantSelect = document.getElementById('variantSelect');
            let normalPrice = null;
            if (variantSelect && variantSelect.value) {
                const vOpt = variantSelect.options[variantSelect.selectedIndex];
                normalPrice = parseFloat(vOpt.dataset.sellingPrice);
            } else {
                const productId = parseInt(document.getElementById('selectedProductId').value);
                if (productId) {
                    const p = productsList.find(x => x.product_id === productId);
                    if (p) normalPrice = parseFloat(p.selling_price);
                }
            }
            if (!isNaN(sellAt) && normalPrice !== null) {
                const diff = normalPrice - sellAt;
                if (diff > 0) {
                    preview.textContent = `Discount: KSh${diff.toFixed(2)} per item`;
                    preview.style.color = '#e74c3c';
                } else if (diff === 0) {
                    preview.textContent = 'No discount applied.';
                    preview.style.color = '#7f8c8d';
                } else {
                    preview.textContent = 'Sell at price is above normal price.';
                    preview.style.color = '#e74c3c';
                }
            } else {
                preview.textContent = '';
            }
        });
    }
});
function showError(msg) {
    const el = document.getElementById('saleError');
    el.textContent = msg;
    el.style.display = 'block';
}
function hideError() {
    document.getElementById('saleError').style.display = 'none';
}