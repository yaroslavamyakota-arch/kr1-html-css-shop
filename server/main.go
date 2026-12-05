package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type User struct {
	ID           string   `json:"ID"`
	Name         string   `json:"Name"`
	Phone        string   `json:"Phone"`
	Email        string   `json:"Email"`
	PasswordHash string   `json:"PasswordHash"`
	Salt         string   `json:"Salt"`
	Favorites    []string `json:"Favorites"`
}
type Order struct {
	Number    string      `json:"Number"`
	Date      string      `json:"Date"`
	UserID    string      `json:"UserID"`
	Status    string      `json:"Status"`
	Items     []OrderItem `json:"Items"`
	Subtotal  float64     `json:"Subtotal"`
	PromoCode string      `json:"PromoCode"`
	Discount  float64     `json:"Discount"`
	Total     float64     `json:"Total"`
}
type OrderItem struct {
	ID       string  `json:"ID,omitempty"`
	Name     string  `json:"Name"`
	Quantity int     `json:"Quantity"`
	Price    float64 `json:"Price"`
}
type Database struct {
	Users  []User
	Orders []Order
}
type Server struct {
	mu       sync.Mutex
	db       Database
	sessions map[string]string
}

// orderResponse is the public API format. Storage keeps the original
// capitalized field names from data.json, while the browser uses camelCase.
type orderResponse struct {
	Number    string              `json:"number"`
	Date      string              `json:"date"`
	Status    string              `json:"status"`
	Items     []orderItemResponse `json:"items"`
	Subtotal  float64             `json:"subtotal"`
	PromoCode string              `json:"promoCode"`
	Discount  float64             `json:"discount"`
	Total     float64             `json:"total"`
}
type orderItemResponse struct {
	ID       string  `json:"id,omitempty"`
	Name     string  `json:"name"`
	Quantity int     `json:"quantity"`
	Price    float64 `json:"price"`
}

type catalogProduct struct {
	Name  string
	Price float64
}

// The server has its own catalog prices. Values sent by the browser are never
// used for the calculation of an order.
var catalog = map[string]catalogProduct{
	"product-1": {"Optimum Nutrition Plant Protein", 4500},
	"product-2": {"PERFECT Sports Diesel", 5200},
	"product-3": {"Sunwarrior Classic Plus", 4800},
	"product-4": {"Macrolife Naturals Macro Meal", 5500},
	"product-5": {"Orgain Organic Protein", 6200},
	"product-6": {"Garden of Life Organic Plant Protein", 5900},
	"product-7": {"NOW Sports Pea Protein", 3900},
	"product-8": {"Myprotein Vegan Protein Blend", 4300},
}

type orderRequest struct {
	Items []struct {
		ID       string `json:"id"`
		Quantity int    `json:"quantity"`
	} `json:"items"`
	PromoCode string `json:"promoCode"`
}

type quoteResponse struct {
	PromoCode string  `json:"promoCode"`
	Subtotal  float64 `json:"subtotal"`
	Discount  float64 `json:"discount"`
	Total     float64 `json:"total"`
}

const dataFile = "server/data.json"

func main() {
	s := &Server{sessions: map[string]string{}}
	s.load()
	mux := http.NewServeMux()
	mux.HandleFunc("/api/register", s.register)
	mux.HandleFunc("/api/login", s.login)
	mux.HandleFunc("/api/logout", s.logout)
	mux.HandleFunc("/api/me", s.me)
	mux.HandleFunc("/api/profile", s.profile)
	mux.HandleFunc("/api/favorites", s.favorites)
	mux.HandleFunc("/api/promo", s.promo)
	mux.HandleFunc("/api/orders", s.orders)
	mux.Handle("/", http.FileServer(http.Dir(".")))
	address := ":8080"
	if port := os.Getenv("PORT"); port != "" {
		address = ":" + port
	}
	if err := http.ListenAndServe(address, mux); err != nil {
		log.Fatal(err)
	}
}

func (s *Server) load() {
	file, err := os.ReadFile(dataFile)
	if err == nil {
		if json.Unmarshal(file, &s.db) == nil {
			// A nil slice becomes JSON null. Old files may contain null, but the
			// application always exposes and saves an empty array instead.
			changed := false
			for i := range s.db.Users {
				if s.db.Users[i].Favorites == nil {
					s.db.Users[i].Favorites = []string{}
					changed = true
				}
			}
			if changed {
				// Persist only the safe legacy migration from null to [].
				_ = s.save()
			}
		}
	}
}
func (s *Server) save() error {
	os.MkdirAll(filepath.Dir(dataFile), 0755)
	data, err := json.MarshalIndent(s.db, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(dataFile, data, 0600)
}
func jsonBody(r *http.Request, target interface{}) error {
	return json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(target)
}
func respond(w http.ResponseWriter, status int, value interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}
func fail(w http.ResponseWriter, status int, text string) {
	respond(w, status, map[string]string{"error": text})
}
func token() string { b := make([]byte, 32); rand.Read(b); return hex.EncodeToString(b) }
func passwordHash(password, salt string) string {
	value := []byte(salt + password)
	for i := 0; i < 100000; i++ {
		sum := sha256.Sum256(value)
		value = sum[:]
	}
	return hex.EncodeToString(value)
}
func publicUser(u User) map[string]interface{} {
	favorites := u.Favorites
	if favorites == nil {
		favorites = []string{}
	}
	return map[string]interface{}{"id": u.ID, "name": u.Name, "phone": u.Phone, "email": u.Email, "favorites": favorites}
}

func publicOrder(o Order) orderResponse {
	items := make([]orderItemResponse, 0, len(o.Items))
	for _, item := range o.Items {
		items = append(items, orderItemResponse{ID: item.ID, Name: item.Name, Quantity: item.Quantity, Price: item.Price})
	}
	return orderResponse{Number: o.Number, Date: o.Date, Status: o.Status, Items: items, Subtotal: o.Subtotal, PromoCode: o.PromoCode, Discount: o.Discount, Total: o.Total}
}

func calculateOrder(in orderRequest) (Order, quoteResponse, error) {
	if len(in.Items) == 0 {
		return Order{}, quoteResponse{}, errors.New("Корзина пуста")
	}
	o := Order{Items: make([]OrderItem, 0, len(in.Items))}
	seen := map[string]bool{}
	for _, item := range in.Items {
		product, ok := catalog[item.ID]
		if !ok || item.Quantity < 1 || item.Quantity > 99 || seen[item.ID] {
			return Order{}, quoteResponse{}, errors.New("В корзине некорректный товар")
		}
		seen[item.ID] = true
		o.Items = append(o.Items, OrderItem{ID: item.ID, Name: product.Name, Quantity: item.Quantity, Price: product.Price})
		o.Subtotal += product.Price * float64(item.Quantity)
	}
	o.PromoCode = strings.ToUpper(strings.TrimSpace(in.PromoCode))
	switch o.PromoCode {
	case "":
	case "PLANT10":
		o.Discount = o.Subtotal * 0.10
	case "WELCOME500":
		if o.Subtotal < 3000 {
			return Order{}, quoteResponse{}, errors.New("Промокод WELCOME500 действует при сумме от 3 000 ₽")
		}
		o.Discount = 500
	default:
		return Order{}, quoteResponse{}, errors.New("Промокод не найден")
	}
	o.Total = o.Subtotal - o.Discount
	if o.Total < 0 {
		o.Total = 0
	}
	return o, quoteResponse{PromoCode: o.PromoCode, Subtotal: o.Subtotal, Discount: o.Discount, Total: o.Total}, nil
}
func (s *Server) current(r *http.Request) (int, error) {
	c, err := r.Cookie("plantfuel_session")
	if err != nil {
		return -1, errors.New("auth")
	}
	id := s.sessions[c.Value]
	for i, u := range s.db.Users {
		if u.ID == id {
			return i, nil
		}
	}
	return -1, errors.New("auth")
}
func (s *Server) session(w http.ResponseWriter, id string) {
	t := token()
	s.sessions[t] = id
	http.SetCookie(w, &http.Cookie{Name: "plantfuel_session", Value: t, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: 60 * 60 * 24 * 7})
}
func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		fail(w, 405, "Метод не поддерживается")
		return
	}
	var in struct{ Name, Phone, Email, Password string }
	if jsonBody(r, &in) != nil || len(in.Password) < 6 || in.Name == "" || !strings.Contains(in.Email, "@") {
		fail(w, 400, "Проверьте заполнение формы")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, u := range s.db.Users {
		if strings.EqualFold(u.Email, in.Email) {
			fail(w, 409, "Аккаунт с таким e-mail уже существует")
			return
		}
	}
	salt := token()
	u := User{ID: token(), Name: in.Name, Phone: in.Phone, Email: strings.ToLower(in.Email), Salt: salt, PasswordHash: passwordHash(in.Password, salt), Favorites: []string{}}
	s.db.Users = append(s.db.Users, u)
	if s.save() != nil {
		fail(w, 500, "Не удалось сохранить данные")
		return
	}
	s.session(w, u.ID)
	respond(w, 201, publicUser(u))
}
func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		fail(w, 405, "Метод не поддерживается")
		return
	}
	var in struct{ Email, Password string }
	if jsonBody(r, &in) != nil {
		fail(w, 400, "Проверьте данные")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, u := range s.db.Users {
		if strings.EqualFold(u.Email, in.Email) && u.PasswordHash == passwordHash(in.Password, u.Salt) {
			s.session(w, u.ID)
			respond(w, 200, publicUser(u))
			return
		}
	}
	fail(w, 401, "Неверный e-mail или пароль")
}
func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	if c, e := r.Cookie("plantfuel_session"); e == nil {
		delete(s.sessions, c.Value)
	}
	http.SetCookie(w, &http.Cookie{Name: "plantfuel_session", Path: "/", MaxAge: -1, HttpOnly: true})
	respond(w, 200, map[string]bool{"ok": true})
}
func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	i, e := s.current(r)
	if e != nil {
		fail(w, 401, "Требуется вход")
		return
	}
	respond(w, 200, publicUser(s.db.Users[i]))
}
func (s *Server) profile(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	i, e := s.current(r)
	if e != nil {
		fail(w, 401, "Требуется вход")
		return
	}
	if r.Method == "GET" {
		respond(w, 200, publicUser(s.db.Users[i]))
		return
	}
	if r.Method != "PUT" {
		fail(w, 405, "Метод не поддерживается")
		return
	}
	var in struct{ Name, Phone, Email string }
	if jsonBody(r, &in) != nil || in.Name == "" {
		fail(w, 400, "Проверьте данные")
		return
	}
	s.db.Users[i].Name = in.Name
	s.db.Users[i].Phone = in.Phone
	s.db.Users[i].Email = in.Email
	if s.save() != nil {
		fail(w, 500, "Не удалось сохранить профиль")
		return
	}
	respond(w, 200, publicUser(s.db.Users[i]))
}
func (s *Server) favorites(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	i, e := s.current(r)
	if e != nil {
		fail(w, 401, "Требуется вход")
		return
	}
	if r.Method == "GET" {
		favorites := s.db.Users[i].Favorites
		if favorites == nil {
			favorites = []string{}
		}
		respond(w, 200, favorites)
		return
	}
	if r.Method != "PUT" {
		fail(w, 405, "Метод не поддерживается")
		return
	}
	var ids []string
	if jsonBody(r, &ids) != nil {
		fail(w, 400, "Некорректные данные")
		return
	}
	if ids == nil {
		ids = []string{}
	}
	unique := make([]string, 0, len(ids))
	seen := map[string]bool{}
	for _, id := range ids {
		if _, exists := catalog[id]; exists && !seen[id] {
			unique = append(unique, id)
			seen[id] = true
		}
	}
	s.db.Users[i].Favorites = unique
	if s.save() != nil {
		fail(w, 500, "Не удалось сохранить избранное")
		return
	}
	respond(w, 200, s.db.Users[i].Favorites)
}

func (s *Server) promo(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		fail(w, 405, "Метод не поддерживается")
		return
	}
	var in orderRequest
	if jsonBody(r, &in) != nil {
		fail(w, 400, "Некорректные данные корзины")
		return
	}
	_, quote, err := calculateOrder(in)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	respond(w, 200, quote)
}
func (s *Server) orders(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	i, e := s.current(r)
	if e != nil {
		fail(w, 401, "Требуется вход")
		return
	}
	if r.Method == "GET" {
		out := []orderResponse{}
		for _, o := range s.db.Orders {
			if o.UserID == s.db.Users[i].ID {
				out = append(out, publicOrder(o))
			}
		}
		respond(w, 200, out)
		return
	}
	if r.Method != "POST" {
		fail(w, 405, "Метод не поддерживается")
		return
	}
	var in orderRequest
	if jsonBody(r, &in) != nil {
		fail(w, 400, "Некорректные данные заказа")
		return
	}
	o, _, err := calculateOrder(in)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	o.Number = "PF-" + time.Now().Format("060102150405")
	o.Date = time.Now().Format("02.01.2006 15:04")
	o.UserID = s.db.Users[i].ID
	o.Status = "Оформлен"
	s.db.Orders = append([]Order{o}, s.db.Orders...)
	if s.save() != nil {
		fail(w, 500, "Не удалось сохранить заказ")
		return
	}
	respond(w, 201, publicOrder(o))
}
