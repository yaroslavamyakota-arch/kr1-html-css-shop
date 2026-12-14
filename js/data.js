// Данные товаров PlantFuel для каталога, корзины и избранного.
// Стоимость указана в рублях.
const plantFuelProducts = [
    { id: 'product-1', name: 'Optimum Nutrition Plant Protein', price: 4500, image: 'images/protein1.jpg', alt: 'Упаковка растительного протеина Optimum Nutrition / Optimum Nutrition plant protein packaging', href: 'product.html#product-1', weight: '740 г', protein: 24 },
    { id: 'product-2', name: 'PERFECT Sports Diesel', price: 5200, image: 'images/protein2.jpg', alt: 'Упаковка растительного протеина PERFECT Sports Diesel / PERFECT Sports Diesel plant protein packaging', href: 'product.html#product-2', weight: '700 г', protein: 23 },
    { id: 'product-3', name: 'Sunwarrior Classic Plus', price: 4800, image: 'images/protein3.jpg', alt: 'Упаковка растительного протеина Sunwarrior Classic Plus / Sunwarrior Classic Plus plant protein packaging', href: 'product.html#product-3', weight: '750 г', protein: 18 },
    { id: 'product-4', name: 'Macrolife Naturals Macro Meal', price: 5500, image: 'images/protein4.jpg', alt: 'Упаковка растительной смеси Macrolife Naturals Macro Meal / Macrolife Naturals Macro Meal plant protein packaging', href: 'product.html#product-4', weight: '615 г', protein: 25 },
    { id: 'product-5', name: 'Orgain Organic Protein', price: 6200, image: 'images/protein5.jpg', alt: 'Упаковка растительного протеина Orgain Organic Protein / Orgain Organic Protein plant protein packaging', href: 'product.html#product-5', weight: '918 г', protein: 21 },
    { id: 'product-6', name: 'Garden of Life Organic Plant Protein', price: 5900, image: 'images/protein6.jpg', alt: 'Упаковка органического растительного протеина Garden of Life / Garden of Life organic plant protein packaging', href: 'product.html#product-6', weight: '480 г', protein: 16 },
    { id: 'product-7', name: 'NOW Sports Pea Protein', price: 3900, image: 'images/protein7.jpg', alt: 'Упаковка горохового протеина NOW Sports / NOW Sports pea protein packaging', href: 'product.html#product-7', weight: '907 г', protein: 24 },
    { id: 'product-8', name: 'Myprotein Vegan Protein Blend', price: 4300, image: 'images/protein8.jpg', alt: 'Упаковка веганского протеина Myprotein / Myprotein vegan protein blend packaging', href: 'product.html#product-8', weight: '500 г', protein: 22 }
];

// Пример объекта товара для практической работы №15.
const product = {
    id: 1,
    title: 'Optimum Nutrition Plant Protein',
    category: 'Растительный протеин',
    price: 4500,
    discountPercent: 0,
    isAvailable: true
};

// Экспорт данных каталога для React-компонентов (единый источник товаров).
window.plantFuelProducts = plantFuelProducts;
