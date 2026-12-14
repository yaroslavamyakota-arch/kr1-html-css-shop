import React,{useEffect,useMemo,useState} from 'react';

import{createRoot}from'react-dom/client';

import './style.css';

const products=window.plantFuelProducts||[];

const money=n=>Number(n||0).toLocaleString('ru-RU')+' ₽';

const imgPath=p=>p.image||'images/protein1.jpg';

function useBridge(){const[version,setVersion]=useState(0);
useEffect(()=>{const f=()=>setVersion(v=>v+1);
window.addEventListener('pf:change',f);
return()=>window.removeEventListener('pf:change',f)},[]);
return{version,cart:window.PlantFuelBridge?.cart?.()||[],favorites:window.PlantFuelBridge?.favorites?.()||[],promo:window.PlantFuelBridge?.promo?.()||null};
}
function Card({p,fav}){return <article className="product-card">
<a className="product-card__image" href={p.href||('product.html#'+p.id)}>
<img src={imgPath(p)} alt={p.alt||p.name} loading="lazy"/>
<span className="product-card__quick">Подробнее <b>↗</b>
</span>
</a>
<div className="product-card__body">
<h3 className="product-card__title">{p.name}</h3>
<p className="product-card__description">{p.weight||''}{p.protein?' · белок '+p.protein+' г на порцию':''}</p>
<div className="product-card__bottom">
<strong>{money(p.price)}</strong>
<div className="pf-card-actions">
<button className={'favorite-toggle '+(fav?'is-active':'')} type="button" data-favorite-toggle={p.id} aria-label="Добавить в избранное" aria-pressed={fav}>{fav?'♥':'♡'}</button>
<button className="button button--outline product-card__button" type="button" data-product={p.id} data-price={p.price}>В корзину</button>
</div>
</div>
</div>
</article>}
function Catalog(){const{favorites}=useBridge();
const[q,Sq]=useState(''),[min,Sm]=useState(''),[max,Sx]=useState(''),[sort,Ss]=useState('default');
const shown=useMemo(()=>products.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())&&p.price>=Number(min||0)&&p.price<=Number(max||Infinity)).sort((a,b)=>sort==='asc'?a.price-b.price:sort==='desc'?b.price-a.price:0),[q,min,max,sort]);
return <>
<div className="pf-catalog-tools">
<input value={q} onChange={e=>Sq(e.target.value)} placeholder="Поиск по каталогу" aria-label="Поиск по каталогу"/>
<input type="number" value={min} onChange={e=>Sm(e.target.value)} placeholder="Цена от" aria-label="Цена от"/>
<input type="number" value={max} onChange={e=>Sx(e.target.value)} placeholder="Цена до" aria-label="Цена до"/>
<select value={sort} onChange={e=>Ss(e.target.value)} aria-label="Сортировка">
<option value="default">По умолчанию</option>
<option value="asc">Сначала дешевле</option>
<option value="desc">Сначала дороже</option>
</select>
<button className="button button--outline" onClick={()=>{Sq('');
Sm('');
Sx('');
Ss('default')}}>Сбросить</button>
</div>
<div className="products-grid products-grid--catalog">{shown.map(p=>
<Card key={p.id} p={p} fav={favorites.includes(p.id)}/>)}</div>
<p className="pf-result-count">Найдено товаров: {shown.length}</p>
</>}
function Favorites(){const{favorites}=useBridge();
const items=products.filter(p=>favorites.includes(p.id));
return items.length?<div className="products-grid products-grid--catalog">{items.map(p=>
<Card key={p.id} p={p} fav/>)}</div>:<div className="feature-empty">
<h2>Пока нет избранных товаров</h2>
<p>Нажмите на сердечко в каталоге, чтобы добавить товар сюда.</p>
<a className="button" href="catalog.html">Перейти в каталог</a>
</div>}
function Cart(){const{cart,promo}=useBridge();
const subtotal=cart.reduce((s,x)=>s+x.price*x.quantity,0);
const discount=promo?.discount||0;
return <section className="cart-page-layout">
<div className="feature-card cart-products-card">
<div className="cart-card-heading">
<span className="eyebrow">ВАШ ВЫБОР</span>
<h2>Товары в корзине</h2>
</div>{cart.length?<div className="pf-cart-list">{cart.map(x=>
<article className="cart-page-item" key={x.id}>
<div className="pf-cart-info">
<strong>{x.name}</strong>
<span>{money(x.price)} за шт.</span>
</div>
<div className="cart-page-item__controls">
<button type="button" data-cart-action="minus" data-product-id={x.id} aria-label="Уменьшить">−</button>
<span className="cart-quantity">{x.quantity}</span>
<button type="button" data-cart-action="plus" data-product-id={x.id} aria-label="Увеличить">+</button>
<button className="cart-remove" type="button" data-cart-action="remove" data-product-id={x.id}>Удалить</button>
</div>
<strong>{money(x.price*x.quantity)}</strong>
</article>)}</div>:<div className="feature-empty">
<h2>Корзина пока пуста</h2>
<p>Добавьте протеин из каталога.</p>
<a className="button" href="catalog.html">Перейти в каталог</a>
</div>}<button className="cart-clear" type="button" data-cart-clear disabled={!cart.length}>Очистить корзину</button>
</div>
<aside className="feature-card cart-summary">
<span className="eyebrow">PLANTFUEL CHECKOUT</span>
<h2>Ваш заказ</h2>
<PromoForm/>
<div className="cart-totals">
<div>
<span>Товары</span>
<strong>{money(subtotal)}</strong>
</div>
<div>
<span>Скидка</span>
<strong className="discount-value">− {money(discount)}</strong>
</div>
<div className="cart-total">
<span>Итого</span>
<strong>{money(Math.max(0,subtotal-discount))}</strong>
</div>
</div>
<p className="feature-note">PLANT10 — скидка 10%;
WELCOME500 — скидка 500 ₽ при сумме от 3 000 ₽.</p>
<CheckoutForm disabled={!cart.length}/>
</aside>
</section>}
function PromoForm(){const[code,setCode]=useState(''),[msg,setMsg]=useState('');
const[busy,setBusy]=useState(false);
const submit=async e=>{e.preventDefault();
setBusy(true);
try{const result=await window.PlantFuelBridge.applyPromo(code);
setMsg('Промокод применён: скидка '+money(result.discount));
setCode(result.code)}catch(err){setMsg(err.message||'Не удалось применить промокод')}finally{setBusy(false)}};
return <form className="promo-form" onSubmit={submit}>
<label htmlFor="pf-promo">Промокод</label>
<div className="promo-entry">
<input id="pf-promo" value={code} onChange={e=>setCode(e.target.value)} placeholder="Например, PLANT10" autoComplete="off"/>
<button className="button button--small" disabled={busy||!code.trim()}>{busy?'Проверяем…':'Применить'}</button>
</div>
<p className="promo-status" aria-live="polite">{msg||'Введите промокод и получите скидку'}</p>
<button className="promo-remove" type="button" onClick={()=>{window.PlantFuelBridge.removePromo();
setCode('');
setMsg('Промокод удалён')}}>Убрать промокод</button>
</form>}
function CheckoutForm({disabled}) {
 const profile=()=>window.PlantFuelBridge?.profile?.()||{name:'',phone:'',email:''};

 const [name,setName]=useState(()=>profile().name),[phone,setPhone]=useState(()=>profile().phone),[email,setEmail]=useState(()=>profile().email);

 useEffect(()=>{
   const sync=()=>{const p=profile();
if(p.id){setName(p.name);
setPhone(p.phone);
setEmail(p.email)}};

   window.addEventListener('pf:change',sync);
sync();

   return()=>window.removeEventListener('pf:change',sync);

 },[]);

 return <form className="account-form" onSubmit={e=>{e.preventDefault();
window.PlantFuelBridge.checkout({name,phone,email})}}>
  <label>Имя<input value={name} onChange={e=>setName(e.target.value)} minLength="2" required autoComplete="name" placeholder="Ваше имя"/>
</label>
  <label>Телефон<input value={phone} onChange={e=>setPhone(e.target.value)} type="tel" required autoComplete="tel" placeholder="+7 (999) 123-45-67"/>
</label>
  <label>E-mail<input value={email} onChange={e=>setEmail(e.target.value)} type="email" required autoComplete="email" placeholder="name@example.com"/>
</label>
  <button className="button button--full" type="submit" disabled={disabled}>Оформить заказ</button>
 </form>
}
function ProteinCalc(){const[w,setW]=useState('70'),[goal,setGoal]=useState('1.6');
const n=Number(w)>0&&Number(w)<=300?Math.round(Number(w)*Number(goal)):0;
return <section className="pf-feature-card">
<div className="pf-feature-heading">
<span className="eyebrow">РАСЧЁТ</span>
<h2>Калькулятор нормы белка</h2>
<p>Ориентировочная суточная норма с учётом вашей цели.</p>
</div>
<div className="pf-calc-fields">
<label>Вес, кг<input type="number" min="1" max="300" value={w} onChange={e=>setW(e.target.value)}/>
</label>
<label>Цель<select value={goal} onChange={e=>setGoal(e.target.value)}>
<option value="1.4">Поддержание формы</option>
<option value="1.6">Снижение веса</option>
<option value="1.8">Набор мышечной массы</option>
</select>
</label>
</div>
<div className="pf-calc-result">{n?<>
<strong>{n} г</strong>
<span>белка в день</span>
</>:'Введите корректный вес'}</div>
<small>Ориентир для учебного расчёта, не индивидуальная медицинская рекомендация.</small>
</section>}
function Compare(){const[ids,setIds]=useState(['product-1','product-2']);
const selected=products.filter(p=>ids.includes(p.id));
const toggle=id=>setIds(a=>a.includes(id)?a.filter(x=>x!==id):a.length<3?[...a,id]:a);
return <section className="pf-feature-card">
<div className="pf-feature-heading">
<span className="eyebrow">ВЫБОР PLANTFUEL</span>
<h2>Сравнение протеинов</h2>
<p>Сопоставьте до трёх продуктов по цене и характеристикам.</p>
</div>
<div className="pf-compare-add">
<select value="" onChange={e=>e.target.value&&toggle(e.target.value)}>
<option value="">Добавить продукт</option>{products.filter(p=>!ids.includes(p.id)).map(p=>
<option key={p.id} value={p.id}>{p.name}</option>)}</select>
<span>{selected.length}/3 товара</span>
</div>
<div className="pf-compare-scroll">
<table className="pf-compare-table">
<thead>
<tr>
<th>Характеристика</th>{selected.map(p=>
<th key={p.id}>{p.name}<button type="button" aria-label="Убрать из сравнения" onClick={()=>toggle(p.id)}>×</button>
</th>)}</tr>
</thead>
<tbody>
<tr>
<td>Цена</td>{selected.map(p=>
<td key={p.id}>{money(p.price)}</td>)}</tr>
<tr>
<td>Масса упаковки</td>{selected.map(p=>
<td key={p.id}>{p.weight||'Нет данных'}</td>)}</tr>
<tr>
<td>Белок на порцию</td>{selected.map(p=>
<td key={p.id}>{Number.isFinite(Number(p.protein))?p.protein+' г':'Нет данных'}</td>)}</tr>
</tbody>
</table>
</div>
</section>}
function Reviews(){const[items,setItems]=useState(()=>{try{return JSON.parse(localStorage.getItem('plantfuel-reviews')||'[]')}catch{return[]}});
const[name,sn]=useState(''),[body,sb]=useState(''),[rating,sr]=useState('5');
const avg=items.length?(items.reduce((a,x)=>a+x.rating,0)/items.length).toFixed(1):'—';
const submit=e=>{e.preventDefault();
const next=[{name:name.trim(),body:body.trim(),rating:Number(rating),date:new Date().toLocaleDateString('ru-RU')},...items];
setItems(next);
localStorage.setItem('plantfuel-reviews',JSON.stringify(next));
sn('');
sb('');
};
return <section className="pf-reviews">
<div className="pf-reviews-head">
<div>
<span className="eyebrow">ОПЫТ ПОКУПАТЕЛЕЙ</span>
<h2>Отзывы покупателей</h2>
<p>Ваш опыт помогает другим выбрать подходящий продукт.</p>
</div>
<div className="pf-rating">
<strong>{avg}</strong>
<span>★★★★★</span>
<small>{items.length} отзывов</small>
</div>
</div>
<form className="pf-review-form" onSubmit={submit}>
<input required maxLength="50" placeholder="Ваше имя" value={name} onChange={e=>sn(e.target.value)}/>
<select value={rating} onChange={e=>sr(e.target.value)} aria-label="Оценка">
<option value="5">★★★★★ — отлично</option>
<option value="4">★★★★☆ — хорошо</option>
<option value="3">★★★☆☆ — нормально</option>
<option value="2">★★☆☆☆ — плохо</option>
<option value="1">★☆☆☆☆ — очень плохо</option>
</select>
<textarea required maxLength="600" placeholder="Поделитесь впечатлением о товаре" value={body} onChange={e=>sb(e.target.value)}/>
<button className="button" type="submit">Опубликовать отзыв</button>
</form>
<div className="pf-review-list">{items.length?items.map((r,i)=>
<article key={i}>
<div>
<strong>{r.name}</strong>
<span>{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)}</span>
</div>
<p>{r.body}</p>
<small>{r.date}</small>
</article>):<p className="muted">Пока нет отзывов. Будьте первым, кто поделится впечатлением.</p>}</div>
</section>}
function FAQ(){const[active,setActive]=useState(0);
const data=[['Чем растительный протеин отличается от сывороточного?','Растительный протеин получают из сырья растительного происхождения: например, гороха, риса или сои. Точный состав зависит от продукта.'],['Какой вкус выбрать?','Если сомневаетесь, начните с привычного вкуса — ванили или шоколада. Также обращайте внимание на состав и подсластители.'],['Можно ли заказать доставку?','Условия и сроки доставки уточняются при оформлении заявки. Доставка предусмотрена по Москве и другим регионам России.']];
return <div className="faq-list pf-faq">{data.map(([q,a],i)=>
<article className={'pf-faq-item '+(active===i?'is-open':'')} key={q}>
<button type="button" aria-expanded={active===i} onClick={()=>setActive(active===i?-1:i)}>
<span>{q}</span>
<i>{active===i?'−':'+'}</i>
</button>
<div className="pf-faq-answer" style={{gridTemplateRows:active===i?'1fr':'0fr'}}>
<div>
<p>{a}</p>
</div>
</div>
</article>)}</div>}
function mount(id,C){const el=document.getElementById(id);
if(el)createRoot(el).render(<C/>)}
function start(){mount('catalog-products-react',Catalog);
mount('favorites-react-root',Favorites);
mount('cart-react-root',Cart);
mount('protein-calculator-react',ProteinCalc);
mount('product-comparison-react',Compare);
mount('reviews-react-root',Reviews);
mount('faq-react-root',FAQ)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);
else start();
