// Основные действия сайта PlantFuel.
// Общие действия магазина: корзина, избранное, заказ и профиль.

document.addEventListener('DOMContentLoaded', function () {
    const STORAGE = {
        cart: 'plantfuel-cart',
        favorites: 'plantfuel-favorites',
        promo: 'plantfuel-promo'
    };

    function readStorage(key, fallback) {
        try {
            const saved = localStorage.getItem(key);
            return saved ? JSON.parse(saved) : fallback;
        } catch (error) {
            return fallback;
        }
    }

    function writeStorage(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            showToast('Не удалось сохранить изменения. Попробуйте ещё раз.');
        }
    }

    function formatPrice(price) {
        return Number(price || 0).toLocaleString('ru-RU') + ' ₽';
    }

    // Гостевой режим всегда начинается с пустой корзины и избранного.
    // Старые общие ключи использовались всеми посетителями и смешивали данные аккаунтов.
    localStorage.removeItem(STORAGE.cart);
    localStorage.removeItem(STORAGE.favorites);
    sessionStorage.removeItem(STORAGE.cart);

    let cart = [];
    let favorites = [];
    let user = { name: '', phone: '', email: '' };
    let orders = [];
    let appliedPromo = null;

    function api(path, method, data) {
        const options = { method: method || 'GET', credentials: 'same-origin', headers: {} };
        if (data !== undefined) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(data); }
        return fetch(path, options).then(function (response) {
            return response.text().then(function (text) {
                let body;
                try {
                    body = text ? JSON.parse(text) : {};
                } catch (error) {
                    const preview = text.trim().slice(0, 100);
                    throw new Error('Сервер (' + response.status + ') вернул не JSON: ' + (preview || 'пустой ответ') + '. Перезапустите актуальную версию Go-сервера.');
                }
                if (!response.ok) throw new Error(body.error || 'Не удалось выполнить запрос');
                return body;
            });
        });
    }

    function cartStorageKey() { return user.id ? 'plantfuel-cart-' + user.id : ''; }
    function normalizeCart(items) {
        if (!Array.isArray(items)) return [];
        return items.map(function (item) {
            return {
                id: item.id || findProduct(item.name)?.id || '',
                name: item.name || '',
                price: Number(item.price) || 0,
                quantity: Math.max(1, Number(item.quantity) || 1)
            };
        }).filter(function (item) { return item.id && item.name && item.price > 0; })
          .reduce(function (unique, item) {
              const saved = unique.find(function (row) { return row.id === item.id; });
              if (saved) saved.quantity += item.quantity;
              else unique.push(item);
              return unique;
          }, []);
    }
    function saveCart() {
        const key = cartStorageKey();
        if (key) writeStorage(key, cart);
    }
    function loadUserCart(account) {
        cart = normalizeCart(readStorage('plantfuel-cart-' + account.id, []));
        renderCart();
    }
    function saveFavorites() {
        if (user.id) api('/api/favorites', 'PUT', favorites).catch(function () { showToast('Не удалось сохранить избранное.'); });
    }
    function saveUser() { if (user.id) api('/api/profile', 'PUT', user).catch(function () { showToast('Не удалось сохранить данные.'); }); }

    // Ненавязчивое уведомление на сайте и история действий в личном кабинете.
    function showToast(message) {
        let toast = document.getElementById('site-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.className = 'site-toast';
            toast.id = 'site-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.classList.add('is-visible');
        window.clearTimeout(showToast.timer);
        showToast.timer = window.setTimeout(function () {
            toast.classList.remove('is-visible');
        }, 3200);
    }

    function findProduct(value) {
        if (typeof plantFuelProducts === 'undefined') return null;
        return plantFuelProducts.find(function (item) {
            return item.id === value || item.name === value;
        }) || null;
    }

    function countCartItems() {
        return cart.reduce(function (sum, item) { return sum + item.quantity; }, 0);
    }

    function getCartSubtotal() {
        return cart.reduce(function (sum, item) { return sum + item.price * item.quantity; }, 0);
    }

    function getPromoDiscount() {
        return appliedPromo && Number.isFinite(appliedPromo.discount) ? appliedPromo.discount : 0;
    }

    function getCartTotal() {
        return Math.max(0, getCartSubtotal() - getPromoDiscount());
    }

    function cartRequest(promoCode) {
        return {
            items: cart.map(function (item) { return { id: item.id, quantity: item.quantity }; }),
            promoCode: promoCode || ''
        };
    }

    function normalizePromoQuote(quote) {
        return {
            code: String(quote.promoCode || quote.code || '').toUpperCase(),
            subtotal: Number(quote.subtotal) || 0,
            discount: Number(quote.discount) || 0,
            total: Number(quote.total) || 0
        };
    }

    if (appliedPromo) appliedPromo = normalizePromoQuote(appliedPromo);

    function refreshPromo() {
        if (!appliedPromo) return;
        if (!cart.length) {
            appliedPromo = null;
            writeStorage(STORAGE.promo, null);
            renderCart();
            return;
        }
        api('/api/promo', 'POST', cartRequest(appliedPromo.code)).then(function (quote) {
            appliedPromo = normalizePromoQuote(quote);
            writeStorage(STORAGE.promo, appliedPromo);
            renderCart();
        }).catch(function () {
            appliedPromo = null;
            writeStorage(STORAGE.promo, null);
            renderCart();
        });
    }

    function createCartItem(item, fullPage) {
        const row = document.createElement('article');
        row.className = fullPage ? 'cart-page-item' : 'cart-item';

        const name = document.createElement('strong');
        name.className = fullPage ? 'cart-page-item__name' : 'cart-item__name';
        name.textContent = item.name;
        row.appendChild(name);

        const price = document.createElement('span');
        price.className = fullPage ? 'cart-page-item__price' : 'cart-item__price';
        price.textContent = formatPrice(item.price * item.quantity);
        row.appendChild(price);

        const controls = document.createElement('div');
        controls.className = fullPage ? 'cart-page-item__controls' : 'cart-item__controls';
        const minus = document.createElement('button');
        minus.type = 'button';
        minus.dataset.cartAction = 'minus';
        minus.dataset.productId = item.id;
        minus.setAttribute('aria-label', 'Уменьшить количество: ' + item.name);
        minus.textContent = '−';

        const quantity = document.createElement('span');
        quantity.className = 'cart-quantity';
        quantity.textContent = item.quantity;

        const plus = document.createElement('button');
        plus.type = 'button';
        plus.dataset.cartAction = 'plus';
        plus.dataset.productId = item.id;
        plus.setAttribute('aria-label', 'Увеличить количество: ' + item.name);
        plus.textContent = '+';

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.cartAction = 'remove';
        remove.dataset.productId = item.id;
        remove.className = 'cart-remove';
        remove.textContent = 'Удалить';

        controls.append(minus, quantity, plus, remove);
        row.appendChild(controls);
        return row;
    }

    function renderCartList(container, fullPage) {
        if (!container) return;
        container.replaceChildren();
        if (cart.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'cart-empty';
            empty.textContent = 'Корзина пока пуста. Добавьте товары из каталога.';
            container.appendChild(empty);
            return;
        }
        cart.forEach(function (item) {
            container.appendChild(createCartItem(item, fullPage));
        });
    }

    function renderCart() {
        document.querySelectorAll('[data-cart-count]').forEach(function (count) {
            count.textContent = countCartItems();
        });
        renderCartList(document.getElementById('cart-items'), false);
        renderCartList(document.getElementById('cart-page-items'), true);

        const panelTotal = document.getElementById('cart-total');
        const pageTotal = document.getElementById('cart-page-total');
        if (panelTotal) panelTotal.textContent = formatPrice(getCartTotal());
        if (pageTotal) pageTotal.textContent = formatPrice(getCartTotal());
        const subtotal = document.getElementById('cart-page-subtotal');
        const discount = document.getElementById('cart-page-discount');
        const promoStatus = document.getElementById('promo-status');
        if (subtotal) subtotal.textContent = formatPrice(getCartSubtotal());
        if (discount) discount.textContent = '− ' + formatPrice(getPromoDiscount());
        if (promoStatus) promoStatus.textContent = appliedPromo ? 'Применён промокод ' + appliedPromo.code : 'Введите промокод и получите скидку';
        const promoInput = document.getElementById('promo-code');
        if (promoInput && appliedPromo) promoInput.value = appliedPromo.code;

        const checkoutButtons = document.querySelectorAll('[data-checkout]');
        checkoutButtons.forEach(function (button) { button.disabled = cart.length === 0; });
        const clearButtons = document.querySelectorAll('[data-cart-clear]');
        clearButtons.forEach(function (button) { button.disabled = cart.length === 0; });
        const cartEmpty = document.getElementById('cart-page-empty');
        const checkoutForm = document.getElementById('cart-checkout-form');
        if (cartEmpty) cartEmpty.hidden = cart.length > 0;
        if (checkoutForm) checkoutForm.hidden = cart.length === 0;
        if (window.PlantFuelBridge) window.dispatchEvent(new CustomEvent('pf:change'));
    }

    function addToCart(item) {
        const found = cart.find(function (row) { return row.id === item.id; });
        if (found) found.quantity += 1;
        else cart.push({ id: item.id, name: item.name, price: item.price, quantity: 1 });
        saveCart();
        renderCart();
        refreshPromo();
        showToast('Добавлено в корзину: ' + item.name);
    }

    // Один делегированный обработчик для всех кнопок добавления в корзину.
    // Он работает и с карточками из HTML, и с карточками, созданными JavaScript.
    document.addEventListener('click', function (event) {
        const button = event.target.closest('[data-product][data-price]');
        if (!button) return;
        const item = findProduct(button.dataset.product) || {
            id: button.dataset.product,
            name: button.dataset.product,
            price: Number(button.dataset.price)
        };
        addToCart(item);
        const oldText = button.textContent;
        button.textContent = 'Добавлено';
        window.setTimeout(function () { button.textContent = oldText; }, 1400);
    });

    document.addEventListener('click', function (event) {
        const actionButton = event.target.closest('[data-cart-action]');
        if (!actionButton) return;
        const item = cart.find(function (row) { return row.id === actionButton.dataset.productId; });
        if (!item) return;
        if (actionButton.dataset.cartAction === 'plus') item.quantity += 1;
        if (actionButton.dataset.cartAction === 'minus') item.quantity -= 1;
        if (actionButton.dataset.cartAction === 'remove' || item.quantity <= 0) {
            cart = cart.filter(function (row) { return row.id !== item.id; });
            showToast('Товар удалён из корзины: ' + item.name);
        }
        saveCart();
        renderCart();
        refreshPromo();
    });

    document.querySelectorAll('[data-cart-open]').forEach(function (button) {
        button.addEventListener('click', function () {
            const panel = document.getElementById('cart-panel');
            const backdrop = document.querySelector('.cart-backdrop');
            if (panel) panel.hidden = false;
            if (backdrop) backdrop.hidden = false;
        });
    });

    document.querySelectorAll('[data-cart-close]').forEach(function (button) {
        button.addEventListener('click', function () {
            const panel = document.getElementById('cart-panel');
            const backdrop = document.querySelector('.cart-backdrop');
            if (panel) panel.hidden = true;
            if (backdrop) backdrop.hidden = true;
        });
    });

    document.querySelectorAll('[data-cart-clear]').forEach(function (button) {
        button.addEventListener('click', function () {
            if (!cart.length) return;
            cart = [];
            saveCart();
            renderCart();
            refreshPromo();
            showToast('Корзина очищена.');
        });
    });

    // Переход к форме оформления из боковой корзины.
    document.querySelectorAll('[data-checkout]').forEach(function (button) {
        button.addEventListener('click', function () {
            if (!cart.length) return;
            const description = cart.map(function (item) {
                return item.name + ' — ' + item.quantity + ' шт.';
            }).join('\n');
            const selectedProduct = document.getElementById('selected-product');
            const summary = document.getElementById('order-cart-summary');
            if (selectedProduct) selectedProduct.value = description;
            if (summary) {
                summary.hidden = false;
                summary.textContent = 'Состав заказа:\n' + description + '\nИтого: ' + formatPrice(getCartTotal());
            }
            const panel = document.getElementById('cart-panel');
            const backdrop = document.querySelector('.cart-backdrop');
            if (panel) panel.hidden = true;
            if (backdrop) backdrop.hidden = true;
            const cartForm = document.getElementById('cart-checkout-form');
            const dialog = document.getElementById('order-dialog');
            if (cartForm) {
                cartForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
                const firstField = cartForm.querySelector('input');
                if (firstField) firstField.focus({ preventScroll: true });
            } else if (dialog && typeof dialog.showModal === 'function') {
                dialog.showModal();
            } else {
                window.location.href = 'cart.html';
            }
        });
    });

    function createOrder(formData) {
        if (!user.id) {
            showToast('Войдите в аккаунт, чтобы оформить заказ.');
            return null;
        }
        return api('/api/orders', 'POST', cartRequest(appliedPromo ? appliedPromo.code : '')).then(function (savedOrder) {
            orders.unshift(normalizeOrder(savedOrder));
            if (formData.name || formData.phone || formData.email) {
                // Do not lose id: it selects the signed-in user's API data.
                user = Object.assign({}, user, {
                    name: formData.name || user.name,
                    phone: formData.phone || user.phone,
                    email: formData.email || user.email
                });
                saveUser();
            }
            cart = [];
            appliedPromo = null;
            writeStorage(STORAGE.promo, null);
            saveCart();
            renderCart();
            renderAccount();
            showToast('Заказ успешно оформлен!');
            return savedOrder;
        }).catch(function (error) {
            showToast(error.message);
            return null;
        });
    }

    // Существующая форма заявки на главной и странице товара.
    const orderForm = document.getElementById('order-form');
    const successMessage = document.getElementById('success-message');
    if (orderForm) {
        if (user.name) orderForm.elements.name.value = user.name;
        if (user.phone) orderForm.elements.phone.value = user.phone;
        if (user.email) orderForm.elements.email.value = user.email;
        orderForm.addEventListener('submit', function (event) {
            event.preventDefault();
            if (!orderForm.checkValidity()) {
                orderForm.reportValidity();
                return;
            }
            const values = {
                name: orderForm.elements.name?.value || '',
                phone: orderForm.elements.phone?.value || '',
                email: orderForm.elements.email?.value || ''
            };
            if (cart.length) createOrder(values);
            else showToast('Спасибо! Мы получили вашу заявку.');
            if (successMessage) successMessage.hidden = false;
            orderForm.reset();
            renderCart();
            renderAccount();
        });
    }

    const closeDialog = document.querySelector('.dialog-close');
    const orderDialog = document.getElementById('order-dialog');
    if (closeDialog && orderDialog) closeDialog.addEventListener('click', function () { orderDialog.close(); });
    document.querySelectorAll('[data-order-open]').forEach(function (button) {
        button.addEventListener('click', function () {
            if (orderDialog && typeof orderDialog.showModal === 'function') orderDialog.showModal();
        });
    });

    // Избранное: кнопки добавляются к карточкам каталога и товарам на странице product.
    function addFavoriteButton(container, item) {
        if (container.querySelector('[data-favorite-toggle]')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'favorite-toggle';
        button.dataset.favoriteToggle = item.id;
        button.setAttribute('aria-pressed', String(favorites.includes(item.id)));
        button.setAttribute('aria-label', (favorites.includes(item.id) ? 'Убрать из избранного: ' : 'Добавить в избранное: ') + item.name);
        button.textContent = favorites.includes(item.id) ? '♥' : '♡';
        container.appendChild(button);
    }

    function setupFavoriteButtons() {
        document.querySelectorAll('.product-card').forEach(function (card) {
            const button = card.querySelector('[data-product][data-price]');
            const item = button ? findProduct(button.dataset.product) : null;
            if (item) addFavoriteButton(card, item);
        });
        document.querySelectorAll('.guide-product').forEach(function (card) {
            const title = card.querySelector('.guide-product__info h3');
            const item = title ? findProduct(title.textContent.trim()) : null;
            if (item) addFavoriteButton(card, item);
        });
    }

    function updateFavoriteButtons() {
        document.querySelectorAll('[data-favorite-toggle]').forEach(function (button) {
            const active = favorites.includes(button.dataset.favoriteToggle);
            const item = findProduct(button.dataset.favoriteToggle);
            button.textContent = active ? '♥' : '♡';
            button.setAttribute('aria-pressed', String(active));
            if (item) button.setAttribute('aria-label', (active ? 'Убрать из избранного: ' : 'Добавить в избранное: ') + item.name);
        });
        document.querySelectorAll('[data-favorites-count]').forEach(function (count) {
            count.textContent = favorites.length;
        });
        if (window.PlantFuelBridge) window.dispatchEvent(new CustomEvent('pf:change'));
    }

    document.addEventListener('click', function (event) {
        const button = event.target.closest('[data-favorite-toggle]');
        if (!button) return;
        const id = button.dataset.favoriteToggle;
        const item = findProduct(id);
        if (!item) return;
        if (favorites.includes(id)) {
            favorites = favorites.filter(function (favoriteId) { return favoriteId !== id; });
            showToast('Удалено из избранного: ' + item.name);
        } else {
            favorites.push(id);
            showToast('Добавлено в избранное: ' + item.name);
        }
        saveFavorites();
        updateFavoriteButtons();
        renderFavoritesPage();
        renderAccountFavorites();
    });

    function createProductCard(item) {
        const card = document.createElement('article');
        card.className = 'product-card';
        card.dataset.name = item.name.toLowerCase();
        card.dataset.price = item.price;

        const link = document.createElement('a');
        link.className = 'product-card__image';
        link.href = item.href;
        const image = document.createElement('img');
        image.src = item.image;
        image.alt = item.alt;
        image.loading = 'lazy';
        image.decoding = 'async';
        link.appendChild(image);

        const body = document.createElement('div');
        body.className = 'product-card__body';
        const title = document.createElement('h3');
        const titleLink = document.createElement('a');
        titleLink.href = item.href;
        titleLink.textContent = item.name;
        title.appendChild(titleLink);
        const bottom = document.createElement('div');
        bottom.className = 'product-card__bottom';
        const price = document.createElement('strong');
        price.textContent = formatPrice(item.price);
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'button button--outline product-card__button';
        add.dataset.product = item.id;
        add.dataset.price = item.price;
        add.textContent = 'В корзину';
        bottom.append(price, add);
        body.append(title, bottom);
        card.append(link, body);
        addFavoriteButton(card, item);
        return card;
    }

    function renderFavoritesPage() {
        const grid = document.getElementById('favorites-grid');
        const empty = document.getElementById('favorites-empty');
        if (!grid || typeof plantFuelProducts === 'undefined') return;
        grid.replaceChildren();
        const favoriteProducts = plantFuelProducts.filter(function (item) { return favorites.includes(item.id); });
        favoriteProducts.forEach(function (item) { grid.appendChild(createProductCard(item)); });
        if (empty) empty.hidden = favoriteProducts.length > 0;
    }

    // The API uses camelCase. The capitalized alternatives are accepted only
    // for previously cached responses from the old server format.
    function normalizeOrder(order) {
        order = order || {};
        const sourceItems = Array.isArray(order.items) ? order.items : (Array.isArray(order.Items) ? order.Items : []);
        return {
            number: order.number !== undefined ? order.number : order.Number,
            date: order.date !== undefined ? order.date : order.Date,
            status: order.status !== undefined ? order.status : order.Status,
            subtotal: order.subtotal !== undefined ? order.subtotal : order.Subtotal,
            promoCode: order.promoCode !== undefined ? order.promoCode : order.PromoCode,
            discount: order.discount !== undefined ? order.discount : order.Discount,
            total: order.total !== undefined ? order.total : order.Total,
            items: sourceItems.map(function (item) {
                return {
                    name: item.name !== undefined ? item.name : item.Name,
                    quantity: item.quantity !== undefined ? item.quantity : item.Quantity,
                    price: item.price !== undefined ? item.price : item.Price
                };
            })
        };
    }

    function normalizeOrders(savedOrders) {
        return Array.isArray(savedOrders) ? savedOrders.map(normalizeOrder) : [];
    }

    function renderOrders() {
        const list = document.getElementById('account-orders');
        if (!list) return;
        list.replaceChildren();
        if (!orders.length) {
            const empty = document.createElement('p');
            empty.className = 'muted';
            empty.textContent = 'У вас пока нет заказов.';
            const catalogLink = document.createElement('a');
            catalogLink.className = 'button button--outline';
            catalogLink.href = 'catalog.html';
            catalogLink.textContent = 'Перейти в каталог';
            list.appendChild(empty);
            list.appendChild(catalogLink);
            return;
        }
        orders.forEach(function (order) {
            const card = document.createElement('article');
            card.className = 'account-order';
            const title = document.createElement('strong');
            title.textContent = 'Заказ ' + order.number;
            const date = document.createElement('span');
            date.textContent = order.date;
            const details = document.createElement('p');
            details.textContent = (order.items || []).map(function (item) {
                return item.name + ' × ' + item.quantity + ' — ' + formatPrice(item.price);
            }).join(', ');
            const total = document.createElement('b');
            total.textContent = formatPrice(order.total);
            const pricing = document.createElement('small');
            pricing.textContent = 'Товары: ' + formatPrice(order.subtotal || order.total) +
                (order.promoCode ? '; промокод ' + order.promoCode + ', скидка ' + formatPrice(order.discount) : '');
            const status = document.createElement('small');
            status.textContent = order.status || 'Оформлен';
            card.append(title, date, details, pricing, total, status);
            list.appendChild(card);
        });
    }

    function renderAccountFavorites() {
        const preview = document.getElementById('account-favorites-preview');
        const empty = document.getElementById('account-favorites-empty');
        if (!preview || typeof plantFuelProducts === 'undefined') return;
        preview.replaceChildren();
        const favoriteProducts = plantFuelProducts.filter(function (item) { return favorites.includes(item.id); });
        favoriteProducts.forEach(function (item) { preview.appendChild(createProductCard(item)); });
        if (empty) empty.hidden = favoriteProducts.length > 0;
    }

    function renderAccount() {
        const form = document.getElementById('account-form');
        if (form) {
            form.elements.name.value = user.name || '';
            form.elements.phone.value = user.phone || '';
            form.elements.email.value = user.email || '';
        }
        renderOrders();
        renderAccountFavorites();
        document.querySelectorAll('[data-favorites-count]').forEach(function (count) {
            count.textContent = favorites.length;
        });
        const greeting = document.getElementById('account-greeting');
        if (greeting && user.name) greeting.textContent = 'Здравствуйте, ' + user.name + '! Здесь можно обновить данные, посмотреть заказы и перейти к сохранённым товарам.';
    }

    const accountForm = document.getElementById('account-form');
    if (accountForm) {
        accountForm.addEventListener('submit', function (event) {
            event.preventDefault();
            if (!accountForm.checkValidity()) {
                accountForm.reportValidity();
                return;
            }
            user = Object.assign({}, user, {
                name: accountForm.elements.name.value.trim(),
                phone: accountForm.elements.phone.value.trim(),
                email: accountForm.elements.email.value.trim()
            });
            saveUser();
            showToast('Данные личного кабинета сохранены.');
        });
    }

    function showAccount(isSignedIn) {
        const auth = document.getElementById('auth-panel');
        const content = document.getElementById('account-content');
        if (auth) auth.hidden = isSignedIn;
        if (content) content.hidden = !isSignedIn;
    }

    function signIn(form, path) {
        const data = Object.fromEntries(new FormData(form));
        api(path, 'POST', data).then(function (account) {
            user = account;
            favorites = Array.isArray(account.favorites) ? account.favorites : [];
            loadUserCart(account);
            return api('/api/orders');
        }).then(function (savedOrders) {
            orders = normalizeOrders(savedOrders);
            showAccount(true);
            renderAccount();
            updateFavoriteButtons();
            renderFavoritesPage();
            showToast('Вы вошли в аккаунт.');
        }).catch(function (error) { showToast(error.message); });
    }

    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    if (loginForm) loginForm.addEventListener('submit', function (event) { event.preventDefault(); if (loginForm.checkValidity()) signIn(loginForm, '/api/login'); else loginForm.reportValidity(); });
    if (registerForm) registerForm.addEventListener('submit', function (event) { event.preventDefault(); if (registerForm.checkValidity()) signIn(registerForm, '/api/register'); else registerForm.reportValidity(); });
    const logoutButton = document.getElementById('logout-button');
    if (logoutButton) logoutButton.addEventListener('click', function () {
        api('/api/logout', 'POST').finally(function () {
            user = { name: '', phone: '', email: '' };
            cart = [];
            favorites = [];
            appliedPromo = null;
            orders = [];
            renderCart();
            renderFavoritesPage();
            showAccount(false);
            updateFavoriteButtons();
            showToast('Вы вышли из аккаунта.');
        });
    });

    function fillCheckoutFromProfile() {
        const form = document.getElementById('cart-checkout-form');
        if (!form || !user.id) return;

        form.elements.name.value = user.name || '';
        form.elements.phone.value = user.phone || '';
        form.elements.email.value = user.email || '';
    }

    function loadAccount() {
        const authPanel = document.getElementById('auth-panel');

        api('/api/me').then(function (account) {
            user = account;
            // Избранное берём только с сервера, корзину — из хранилища этого аккаунта.
            favorites = Array.isArray(account.favorites) ? account.favorites : [];
            loadUserCart(account);
            fillCheckoutFromProfile();
            updateFavoriteButtons();
            renderFavoritesPage();
            renderAccountFavorites();
            document.querySelectorAll('[data-favorites-count]').forEach(function (count) {
                count.textContent = favorites.length;
            });

            if (!authPanel) { notifyReact(); return; }
            return api('/api/orders').then(function (savedOrders) {
                orders = normalizeOrders(savedOrders);
                showAccount(true);
                renderAccount();
                notifyReact();
            });
        }).catch(function () {
            user = { name: '', phone: '', email: '' };
            cart = [];
            favorites = [];
            appliedPromo = null;
            renderCart();
            updateFavoriteButtons();
            renderFavoritesPage();
            renderAccountFavorites();
            document.querySelectorAll('[data-favorites-count]').forEach(function (count) { count.textContent = '0'; });
            if (authPanel) showAccount(false);
            notifyReact();
        });
    }

    // Промокоды корзины.
    const promoForm = document.getElementById('promo-form');
    if (promoForm) {
        promoForm.addEventListener('submit', function (event) {
            event.preventDefault();
            const input = document.getElementById('promo-code');
            const code = input ? input.value.trim().toUpperCase() : '';
            if (!code) {
                appliedPromo = null;
                writeStorage(STORAGE.promo, null);
                renderCart();
                showToast('Промокод удалён.');
                return;
            }
            api('/api/promo', 'POST', cartRequest(code)).then(function (quote) {
                appliedPromo = normalizePromoQuote(quote);
                writeStorage(STORAGE.promo, appliedPromo);
                renderCart();
                showToast('Промокод применён.');
            }).catch(function (error) { showToast(error.message); });
        });
    }
    const promoRemove = document.querySelector('[data-promo-remove]');
    if (promoRemove) {
        promoRemove.addEventListener('click', function () {
            appliedPromo = null;
            writeStorage(STORAGE.promo, null);
            const input = document.getElementById('promo-code');
            if (input) input.value = '';
            renderCart();
            showToast('Промокод удалён.');
        });
    }

    // Оформление заказа на отдельной странице корзины.
    const cartCheckoutForm = document.getElementById('cart-checkout-form');
    if (cartCheckoutForm) {
        cartCheckoutForm.addEventListener('submit', function (event) {
            event.preventDefault();
            if (!cart.length) return;
            if (!cartCheckoutForm.checkValidity()) {
                cartCheckoutForm.reportValidity();
                return;
            }
            if (!user.id) {
                showToast('Войдите в аккаунт, чтобы оформить заказ.');
                window.location.href = 'account.html';
                return;
            }
            createOrder({
                name: cartCheckoutForm.elements.name.value.trim(),
                phone: cartCheckoutForm.elements.phone.value.trim(),
                email: cartCheckoutForm.elements.email.value.trim()
            });
            cartCheckoutForm.reset();
        });
    }

    // Мобильное меню.
    const menuButton = document.querySelector('.menu-toggle');
    const menu = document.querySelector('.site-nav');
    if (menuButton && menu) {
        menuButton.addEventListener('click', function () {
            menu.classList.toggle('is-open');
            menuButton.setAttribute('aria-expanded', String(menu.classList.contains('is-open')));
        });
    }

    // Поиск и фильтр товаров в каталоге.
    const search = document.getElementById('search-products');
    const priceFrom = document.getElementById('price-from');
    const priceTo = document.getElementById('price-to');
    const cards = document.querySelectorAll('#catalog-products .product-card');
    function filterProducts() {
        const phrase = search ? search.value.toLowerCase() : '';
        const min = priceFrom && priceFrom.value ? Number(priceFrom.value) : 0;
        const max = priceTo && priceTo.value ? Number(priceTo.value) : Infinity;
        cards.forEach(function (card) {
            const name = (card.dataset.name || '').toLowerCase();
            const price = Number(card.dataset.price);
            card.hidden = !name.includes(phrase) || price < min || price > max;
        });
    }
    [search, priceFrom, priceTo].forEach(function (field) {
        if (field) field.addEventListener('input', filterProducts);
    });
    const resetFilters = document.getElementById('reset-filters');
    if (resetFilters) {
        resetFilters.addEventListener('click', function () {
            if (search) search.value = '';
            if (priceFrom) priceFrom.value = '';
            if (priceTo) priceTo.value = '';
            filterProducts();
        });
    }

    // Общие виджеты добавляются на страницы, где их нет в разметке.
    if (!document.querySelector('.chat-launcher')) {
        const tools = document.createElement('div');
        tools.className = 'floating-tools';
        tools.innerHTML = '<button class="chat-launcher" type="button" aria-label="Открыть контакты консультанта" aria-expanded="false"><span class="chat-launcher__icon" aria-hidden="true">✉</span><span class="chat-launcher__label">Есть вопрос?</span></button><button class="to-top" type="button" aria-label="Вернуться наверх"><svg aria-hidden="true" viewBox="0 0 64 64"><path d="M32 52V29M32 29C18 30 11 21 12 10c12 0 20 7 20 19M32 36c14 0 21-9 20-20-12 0-20 7-20 19"></path><path d="M23 52h18"></path></svg></button>';
        const panel = document.createElement('aside');
        panel.className = 'chat-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Связь с консультантом PlantFuel');
        panel.innerHTML = '<div class="chat-panel__head"><strong>PlantFuel</strong><button class="chat-close" type="button" aria-label="Закрыть">×</button></div><div class="chat-panel__body"><p class="chat-online">Консультант онлайн</p><a class="button button--outline" href="contacts.html">Написать нам</a></div>';
        document.body.append(tools, panel);
    }

    // Окно консультанта.
    const chatButton = document.querySelector('.chat-launcher');
    const chatPanel = document.querySelector('.chat-panel');
    const chatClose = document.querySelector('.chat-close');
    if (chatButton && chatPanel) {
        chatButton.addEventListener('click', function () {
            chatPanel.hidden = !chatPanel.hidden;
            chatButton.setAttribute('aria-expanded', String(!chatPanel.hidden));
        });
    }
    if (chatClose && chatPanel) {
        chatClose.addEventListener('click', function () {
            chatPanel.hidden = true;
            if (chatButton) chatButton.setAttribute('aria-expanded', 'false');
        });
    }

    // Карусель отзывов.
    const reviewTrack = document.getElementById('review-track');
    const reviews = reviewTrack ? Array.from(reviewTrack.children) : [];
    const reviewDots = document.querySelectorAll('[data-review-dot]');
    const reviewWindow = document.querySelector('.review-window');
    let reviewNumber = 0;
    let reviewTimer;

    function showReview(number) {
        if (!reviewTrack || !reviews.length) return;
        reviewNumber = (number + reviews.length) % reviews.length;
        reviewTrack.style.transform = 'translateX(-' + reviewNumber * 100 + '%)';
        reviewDots.forEach(function (dot, index) {
            dot.classList.toggle('is-active', index === reviewNumber);
        });
    }

    function startReviewTimer() {
        if (reviews.length < 2) return;
        clearInterval(reviewTimer);
        reviewTimer = setInterval(function () { showReview(reviewNumber + 1); }, 5000);
    }

    const previousReview = document.querySelector('[data-review-prev]');
    const nextReview = document.querySelector('[data-review-next]');
    if (previousReview) previousReview.addEventListener('click', function () { showReview(reviewNumber - 1); startReviewTimer(); });
    if (nextReview) nextReview.addEventListener('click', function () { showReview(reviewNumber + 1); startReviewTimer(); });
    reviewDots.forEach(function (dot) {
        dot.addEventListener('click', function () { showReview(Number(dot.dataset.reviewDot)); startReviewTimer(); });
    });
    if (reviewWindow) {
        reviewWindow.addEventListener('mouseenter', function () { clearInterval(reviewTimer); });
        reviewWindow.addEventListener('mouseleave', startReviewTimer);
    }
    showReview(0);
    startReviewTimer();

    // Выпадающее меню каталога.
    document.querySelectorAll('.nav-dropdown__toggle').forEach(function (button) {
        const dropdown = button.closest('.nav-dropdown');
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            const isOpen = dropdown.classList.toggle('is-open');
            button.setAttribute('aria-expanded', String(isOpen));
        });
        dropdown.querySelectorAll('.nav-dropdown__menu a').forEach(function (link) {
            link.addEventListener('click', function () {
                dropdown.classList.remove('is-open');
                button.setAttribute('aria-expanded', 'false');
            });
        });
    });
    document.addEventListener('click', function (event) {
        if (!event.target.closest('.nav-dropdown')) {
            document.querySelectorAll('.nav-dropdown.is-open').forEach(function (dropdown) {
                dropdown.classList.remove('is-open');
                const button = dropdown.querySelector('.nav-dropdown__toggle');
                if (button) button.setAttribute('aria-expanded', 'false');
            });
        }
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            document.querySelectorAll('.nav-dropdown.is-open').forEach(function (dropdown) {
                dropdown.classList.remove('is-open');
                const button = dropdown.querySelector('.nav-dropdown__toggle');
                if (button) button.setAttribute('aria-expanded', 'false');
            });
            const panel = document.getElementById('cart-panel');
            const backdrop = document.querySelector('.cart-backdrop');
            if (panel) panel.hidden = true;
            if (backdrop) backdrop.hidden = true;
        }
    });

    // Подсказка по способу доставки.
    const deliveryMethod = document.getElementById('delivery-method');
    const deliveryCity = document.getElementById('delivery-city');
    const deliveryResult = document.getElementById('delivery-result');
    function updateDeliveryInfo() {
        if (!deliveryMethod || !deliveryResult) return;
        const city = deliveryCity ? deliveryCity.value.trim() : '';
        let title = '';
        let message = '';
        if (deliveryMethod.value === 'courier') {
            title = 'Курьер по Москве';
            message = city ? 'Для адреса «' + city + '» ориентир — 1–2 рабочих дня. Точную дату и стоимость подтвердим после проверки адреса и состава заказа.' : 'Ориентир по Москве — 1–2 рабочих дня. Точную дату и стоимость подтвердим после уточнения адреса и состава заказа.';
        } else if (deliveryMethod.value === 'pickup') {
            title = 'Самовывоз в Москве';
            message = 'Самовывоз бесплатный. Обычно заказ можно забрать через 1–2 рабочих дня после подтверждения наличия. Адрес точки указан на Яндекс.Карте; время согласуйте заранее.';
        } else {
            title = 'Доставка по России';
            message = city ? 'Для города «' + city + '» ориентир — 3–10 рабочих дней. Точный срок и стоимость зависят от службы и будут подтверждены перед отправкой.' : 'Ориентир по России — 3–10 рабочих дней. Укажите город, чтобы консультант уточнил доступную службу, срок и стоимость.';
        }
        const heading = deliveryResult.querySelector('strong');
        const paragraph = deliveryResult.querySelector('p');
        if (heading) heading.textContent = title;
        if (paragraph) paragraph.textContent = message;
    }
    if (deliveryMethod) deliveryMethod.addEventListener('change', updateDeliveryInfo);
    if (deliveryCity) deliveryCity.addEventListener('input', updateDeliveryInfo);
    updateDeliveryInfo();

    const topButton = document.querySelector('.to-top');
    if (topButton) {
        window.addEventListener('scroll', function () { topButton.classList.toggle('is-visible', window.scrollY > 400); });
        topButton.addEventListener('click', function () { window.scrollTo(0, 0); });
    }

    function notifyReact() { window.dispatchEvent(new CustomEvent('pf:change')); }
    window.PlantFuelBridge = {
        cart: function () { return cart.map(function (x) { return Object.assign({}, x); }); },
        favorites: function () { return favorites.slice(); },
        promo: function () { return appliedPromo ? Object.assign({}, appliedPromo) : null; },
        profile: function () { return { id: user.id || null, name: user.name || '', phone: user.phone || '', email: user.email || '' }; },
        applyPromo: function (code) { return api('/api/promo', 'POST', cartRequest(String(code || '').trim().toUpperCase())).then(function (quote) { appliedPromo = normalizePromoQuote(quote); renderCart(); notifyReact(); return appliedPromo; }); },
        removePromo: function () { appliedPromo = null; writeStorage(STORAGE.promo, null); renderCart(); notifyReact(); },
        refresh: notifyReact,
        checkout: function (data) { var form = document.getElementById('cart-checkout-form'); if (!form) return; form.elements.name.value = data.name || ''; form.elements.phone.value = data.phone || ''; form.elements.email.value = data.email || ''; if (typeof form.requestSubmit === 'function') form.requestSubmit(); else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
    };
    // Инициализация данных на странице.
    setupFavoriteButtons();
    updateFavoriteButtons();
    renderCart();
    renderFavoritesPage();
    renderAccount();
    loadAccount();
    refreshPromo();
});
