/* checkout-interceptor.js */
(function() {
  if (window.CodKingInitialized) return;
  window.CodKingInitialized = true;

  const config = window.CodKingConfig || {
    prepaidDiscountType: 'PERCENTAGE',
    prepaidDiscountValue: 10,
    partialPaymentType: 'PERCENTAGE',
    partialPaymentValue: 10,
    codFee: 99
  };

  let currentCart = null;
  let selectedOption = 'full'; // 'full', 'partial', 'cod'

  // Format money function
  const formatMoney = (cents) => {
    return '₹' + (cents / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const createModal = () => {
    const overlay = document.createElement('dialog');
    overlay.className = 'cod-king-overlay';
    overlay.innerHTML = '<div class="cod-king-modal"><div class="cod-king-notice">Please complete this step before continuing.</div><div class="cod-king-header"><div class="cod-king-header-brand">Payment Options</div><button class="cod-king-close-btn">&times;</button></div><div class="cod-king-body"><div class="cod-king-order-summary"><div class="cod-king-summary-left"><div class="cod-king-summary-title">Order Summary</div><div class="cod-king-summary-items" id="cod-king-item-count">0 Items</div></div><div class="cod-king-summary-price" id="cod-king-cart-total">₹0.00</div></div><div class="cod-king-options-title">Choose your payment option</div><div class="cod-king-option cod-king-selected" data-option="full"><div class="cod-king-option-left"><div class="cod-king-option-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2" ry="2"></rect><line x1="3" y1="10" x2="21" y2="10"></line></svg></div><div class="cod-king-option-details"><div class="cod-king-option-title">Full Payment <span class="cod-king-badge">Flat '+config.prepaidDiscountValue+(config.prepaidDiscountType==='PERCENTAGE'?'%':'₹')+' Off</span></div><div class="cod-king-option-desc" id="cod-king-desc-full">Pay now and get discount</div></div></div><div class="cod-king-option-right"><div class="cod-king-option-price" id="cod-king-price-full">₹0.00</div><div class="cod-king-radio"><div class="cod-king-radio-inner"></div></div></div></div><div class="cod-king-option" data-option="partial"><div class="cod-king-option-left"><div class="cod-king-option-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2" ry="2"></rect><line x1="3" y1="10" x2="21" y2="10"></line></svg></div><div class="cod-king-option-details"><div class="cod-king-option-title">Partial Payment</div><div class="cod-king-option-desc" id="cod-king-desc-partial">Pay a deposit now</div></div></div><div class="cod-king-option-right"><div class="cod-king-option-price" id="cod-king-price-partial">₹0.00</div><div class="cod-king-radio"><div class="cod-king-radio-inner"></div></div></div></div><div class="cod-king-option" data-option="cod"><div class="cod-king-option-left"><div class="cod-king-option-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 17h4V14h-4v3zM20 9V7c0-1.1-.9-2-2-2H6c-1.1 0-2 .9-2 2v2M22 13v6c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2v-6"/></svg></div><div class="cod-king-option-details"><div class="cod-king-option-title">Cash On Delivery <span class="cod-king-badge cod-king-badge-cod">+₹'+config.codFee+' COD fee</span></div><div class="cod-king-option-desc" id="cod-king-desc-cod">Pay on delivery</div></div></div><div class="cod-king-option-right"><div class="cod-king-option-price" id="cod-king-price-cod">₹0.00</div><div class="cod-king-radio"><div class="cod-king-radio-inner"></div></div></div></div></div><div class="cod-king-footer"><button class="cod-king-submit"><span>Proceed to Payment</span><div class="cod-king-spinner"></div></button><div class="cod-king-footer-note"><span>* Taxes computed later</span></div></div></div>';
    document.body.appendChild(overlay);

    // Event listeners
    overlay.querySelector('.cod-king-close-btn').addEventListener('click', () => {
      overlay.close();
      document.body.classList.remove('cod-king-active');
    });

    const options = overlay.querySelectorAll('.cod-king-option');
    options.forEach(opt => {
      opt.addEventListener('click', function() {
        options.forEach(o => o.classList.remove('cod-king-selected'));
        this.classList.add('cod-king-selected');
        selectedOption = this.dataset.option;
      });
    });

    const submitBtn = overlay.querySelector('.cod-king-submit');
    submitBtn.addEventListener('click', async () => {
      if (submitBtn.classList.contains('loading')) return;
      submitBtn.classList.add('loading');
      
      try {
        const response = await fetch('/apps/cod-king/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cart: currentCart, option: selectedOption, config })
        });
        const data = await response.json();
        if (data.redirectUrl) {
          window.location.href = data.redirectUrl;
        } else {
          alert(data.error || "Something went wrong!");
        }
      } catch (err) {
        console.error(err);
        alert("Network error occurred.");
      } finally {
        submitBtn.classList.remove('loading');
      }
    });

    return overlay;
  };

  let modalOverlay = null;

  const updateModalContent = () => {
    if (!currentCart || !modalOverlay) return;

    const subtotal = currentCart.total_price; // cents
    document.getElementById('cod-king-item-count').innerText = `${currentCart.item_count} Item(s)`;
    document.getElementById('cod-king-cart-total').innerText = formatMoney(subtotal);

    // Full Payment
    let discountAmount = config.prepaidDiscountType === 'PERCENTAGE' 
      ? subtotal * (config.prepaidDiscountValue / 100)
      : config.prepaidDiscountValue * 100;
    
    let fullPayFinal = subtotal - discountAmount;
    if (fullPayFinal < 0) fullPayFinal = 0;
    
    document.getElementById('cod-king-price-full').innerText = formatMoney(fullPayFinal);
    document.getElementById('cod-king-desc-full').innerText = `Pay ${formatMoney(fullPayFinal)} now and get ${formatMoney(discountAmount)} off`;

    // Partial Payment
    let partialDeposit = config.partialPaymentType === 'PERCENTAGE'
      ? subtotal * (config.partialPaymentValue / 100)
      : config.partialPaymentValue * 100;

    let partialRemaining = subtotal - partialDeposit;
    document.getElementById('cod-king-price-partial').innerText = formatMoney(partialDeposit);
    document.getElementById('cod-king-desc-partial').innerText = `Pay ${formatMoney(partialDeposit)} now and ${formatMoney(partialRemaining)} on delivery`;

    // COD
    let codFeeCents = config.codFee * 100;
    let codFinal = subtotal + codFeeCents;
    document.getElementById('cod-king-price-cod').innerText = formatMoney(codFinal);
    document.getElementById('cod-king-desc-cod').innerText = `Pay ${formatMoney(codFinal)} on delivery`;
  };

  const showModal = async () => {
    if (!modalOverlay) modalOverlay = createModal();
    
    // Fetch latest cart (bypass cache)
    const res = await fetch('/cart.js?v=' + Date.now());
    currentCart = await res.json();
    
    if (currentCart.item_count === 0) {
      window.location.href = '/checkout';
      return;
    }

    updateModalContent();
    document.body.classList.add('cod-king-active');
    modalOverlay.showModal();
  };

  // Intercept checkout form submits
  document.addEventListener('submit', (e) => {
    const target = e.target;
    if (target.tagName === 'FORM' && (target.action.includes('/cart') || target.action.includes('/checkout'))) {
      const activeElement = document.activeElement;
      if (activeElement && (activeElement.name === 'checkout' || activeElement.value === 'Checkout')) {
        e.preventDefault();
        
        // Sync the form data (quantities/notes) before showing modal
        const formData = new FormData(target);
        fetch('/cart/update.js', { method: 'POST', body: formData }).then(() => {
          showModal();
        });
      }
    }
  });

  // Intercept dynamic checkout buttons (Buy Now)
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[name="checkout"], .shopify-payment-button__button');
    if (target) {
      // It's a checkout button
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      
      // If it's a Buy Now button, we need to add the item to cart first
      if (target.classList.contains('shopify-payment-button__button') || target.closest('.shopify-payment-button')) {
        const form = target.closest('form');
        if (form) {
          const formData = new FormData(form);
          fetch('/cart/clear.js', { method: 'POST' }).then(() => {
            fetch('/cart/add.js', {
              method: 'POST',
              body: formData
            }).then(() => showModal());
          });
        }
      } else {
        showModal();
      }
    }
  }, true); // useCapture to catch it early

})();
