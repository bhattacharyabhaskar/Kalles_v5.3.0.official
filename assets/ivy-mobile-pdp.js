import { formatMoney } from '@theme/utilities';

(() => {
  const mobile = window.matchMedia('(max-width: 767px)');

  function readCents(value) {
    if (!/^\d+$/.test(value || '')) return null;
    const cents = Number(value);
    return Number.isSafeInteger(cents) ? cents : null;
  }

  function renderMoney(container, cents) {
    const money = document.createElement('span');
    money.className = 'hdt-money';
    money.innerHTML = formatMoney(cents, window.themeHDN.settings.currencyFormat);
    container.replaceChildren(money);
  }

  function initialize(section) {
    if (section.dataset.ivyMobileInitialized) return;
    section.dataset.ivyMobileInitialized = 'true';

    const addons = section.querySelector('.ivy-mobile-addons');
    if (addons) {
      const updateAddons = () => { addons.open = !mobile.matches; };
      updateAddons();
      mobile.addEventListener('change', updateAddons);
    }

    const returnModal = section.querySelector('.ivy-mobile-returns hdt-modal');
    const returnDialog = returnModal?.querySelector('dialog');
    if (returnDialog) {
      returnDialog.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        returnModal.close();
      });
      mobile.addEventListener('change', () => {
        if (!mobile.matches && returnDialog.open) returnModal.close();
      });
    }

    const reviewsLink = section.querySelector('.ivy-mobile-reviews-link');
    const reviewsModal = section.querySelector('.ivy-mobile-reviews-modal');
    const reviewsDialog = reviewsModal?.querySelector('dialog');
    const reviewsEmbed = reviewsModal?.querySelector('.ivy-store-reviews-embed');
    const reviewsStatus = reviewsModal?.querySelector('.ivy-reviews-status');
    if (reviewsLink && reviewsDialog && reviewsEmbed && reviewsStatus) {
      let loadingReviews = false;
      reviewsLink.addEventListener('click', () => {
        if (loadingReviews || reviewsEmbed.querySelector('iframe')) return;
        loadingReviews = true;
        reviewsStatus.textContent = 'Loading store reviews...';
        const script = document.createElement('script');
        const observer = new MutationObserver(() => {
          if (!reviewsEmbed.querySelector('iframe')) return;
          clearTimeout(timeout);
          observer.disconnect();
          reviewsStatus.hidden = true;
          loadingReviews = false;
        });
        const fail = () => {
          clearTimeout(timeout);
          observer.disconnect();
          script.remove();
          loadingReviews = false;
          reviewsStatus.hidden = false;
          reviewsStatus.textContent = 'Reviews could not be loaded here. Please use the homepage link below.';
          console.error('Unable to load the store reviews widget.');
        };
        const timeout = setTimeout(fail, 15000);
        observer.observe(reviewsEmbed, { childList: true, subtree: true });
        script.addEventListener('error', fail, { once: true });
        script.src = reviewsEmbed.dataset.reviewsScript;
        document.head.appendChild(script);
      });
      reviewsDialog.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        reviewsModal.close();
      });
      mobile.addEventListener('change', () => {
        if (!mobile.matches && reviewsDialog.open) reviewsModal.close();
      });
    }

    const productInfo = section.querySelector('.hdt-product-info__list');
    const sticky = section.querySelector('.hdt-sticky-btn-atc');
    const stickyPrice = sticky?.querySelector('.ivy-mobile-sticky-price');
    if (!productInfo || !stickyPrice) return;

    const priceData = productInfo.querySelector('[data-ivy-regular-price]');
    if (!priceData) return;

    const initialPrice = readCents(priceData.dataset.ivyPrice);
    const regularPrice = readCents(priceData.dataset.ivyRegularPrice);
    const fixedPrice = priceData.dataset.ivyPriceVaries === 'false';
    const isSaree = stickyPrice.dataset.ivySaree === 'true';
    const label = stickyPrice.querySelector('span');
    const amount = stickyPrice.querySelector('strong');
    const note = productInfo.querySelector('.ivy-mobile-estimate-note');
    let selected = priceData.dataset.ivySelected === 'true';
    let productPrice = initialPrice;

    const updatePrice = () => {
      const selectedAddons = [...productInfo.querySelectorAll('.addon-checkbox:checked')];
      const addonPrices = selectedAddons.map(addon => readCents(addon.dataset.ivyPrice));
      const hasAddons = selectedAddons.length > 0;
      const invalid = productPrice === null || addonPrices.some(price => price === null);

      label.textContent = hasAddons ? 'Est. total' : (isSaree ? 'Saree price' : 'Price');
      stickyPrice.hidden = false;
      sticky.classList.add('ivy-mobile-sticky-ready');
      if (note) {
        note.hidden = !hasAddons;
        note.textContent = invalid
          ? 'Estimated total unavailable. Check the cart for the final price.'
          : 'Estimated total includes selected add-ons. Final discounts, shipping and taxes are calculated in the cart or at checkout.';
      }

      if (!selected) {
        amount.textContent = 'Select options';
      } else if (invalid) {
        amount.textContent = 'See cart';
        console.error('Unable to calculate the product estimate: price data is missing or invalid.');
      } else {
        const total = addonPrices.reduce((sum, price) => sum + price, productPrice);
        if (!Number.isSafeInteger(total)) {
          amount.textContent = 'See cart';
          if (note) note.textContent = 'Estimated total unavailable. Check the cart for the final price.';
          console.error('Unable to calculate the product estimate: total exceeds the supported range.');
          return;
        }
        renderMoney(amount, total);
        document.dispatchEvent(new CustomEvent('currency:update'));
      }
    };

    productInfo.addEventListener('change', event => {
      if (event.target.matches('.addon-checkbox')) updatePrice();
    });
    productInfo.addEventListener('click', event => {
      if (event.target.closest('.js-addon-box')) updatePrice();
    });

    const form = productInfo.querySelector('.hdt-main-product-form');
    form?.addEventListener('variant:change', event => {
      const variantPrice = event.detail?.variant?.price;
      selected = Number.isSafeInteger(variantPrice) && variantPrice >= 0;
      productPrice = selected && fixedPrice && variantPrice === regularPrice
        ? initialPrice
        : (selected ? variantPrice : null);

      queueMicrotask(() => {
        if (mobile.matches && selected && fixedPrice && productPrice !== null && productPrice !== variantPrice) {
          const price = productInfo.querySelector('.hdt-product__price .hdt-price__sale hdt-price');
          const compare = productInfo.querySelector('.hdt-product__price .hdt-price__sale hdt-compare-at-price');
          if (price && compare) {
            const current = price.querySelector('.hdt-money');
            const original = compare.querySelector('.hdt-money');
            if (current && original) {
              const currentMoney = document.createElement('span');
              const originalMoney = document.createElement('span');
              renderMoney(currentMoney, productPrice);
              renderMoney(originalMoney, variantPrice);
              current.replaceWith(currentMoney.firstElementChild);
              original.replaceWith(originalMoney.firstElementChild);
              compare.hidden = false;
            }
          }
        }
        updatePrice();
      });
    });

    updatePrice();
  }

  function initializeAll(root) {
    root.querySelectorAll('.ivy-mobile-pdp').forEach(initialize);
  }

  initializeAll(document);
  document.addEventListener('shopify:section:load', event => initializeAll(event.target));
})();
