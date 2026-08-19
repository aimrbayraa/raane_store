import React, { useState, useEffect, useCallback } from "react";
import {
  Plus, Pencil, Trash2, X, ChevronLeft, ChevronRight, Check, Package,
  Lock, LogOut, Copy, ZoomIn, ClipboardList, Landmark, Clock, CheckCircle2
} from "lucide-react";

/* ============================================================
   Render дээр ажиллахад зориулагдсан хувилбар + Background зурагтай
   ============================================================ */

const ADMIN_PIN = "2026";

const DEFAULT_SETTINGS = {
  bankName: "Хас банк",
  accountNumber: "5006103596",
  accountHolder: "Баярсайхан",
};

const COLOR_MAP = {
  "цагаан": "#EDE8DC", "хар": "#161512", "улаан": "#7A2E28", "цэнхэр": "#2C4A5E",
  "ногоон": "#3A4F3C", "шар": "#C9A227", "хүрэн": "#5A4630", "саарал": "#6B6A63",
  "ягаан": "#A66C7A", "нил ягаан": "#5C4A6B", "оранж": "#A65B2E", "алтан шар": "#C9A45C",
};

function colorSwatch(name) {
  return COLOR_MAP[name.trim().toLowerCase()] || "#8A8478";
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function formatPrice(n) {
  if (!n && n !== 0) return "";
  return Math.round(n).toLocaleString("mn-MN") + "₮";
}

/* ---------- LocalStorage (Render дээр ажиллуулахын тулд өөрчилсөн) ---------- */
async function sGet(key) {
  try {
    const r = localStorage.getItem(key);
    return r ? JSON.parse(r) : null;
  } catch { return null; }
}
async function sSet(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch { return false; }
}
async function sDelete(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch { return false; }
}
async function sList(prefix) {
  try {
    return Object.keys(localStorage).filter(k => k.startsWith(prefix));
  } catch { return []; }
}

const SEED = {
  name: "Ноосон цамц",
  price: 189000,
  description: "Зөөлөн, дулаан 100% ноосон материалаар хийсэн, өдөр тутмын болон албан ёсны хослолд тохирох цамц.",
  imageUrl: "",
  colors: ["Хар", "Цагаан", "Хүрэн"],
  sizes: ["S", "M", "L", "XL"],
};

export default function App() {
  const [products, setProducts] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [selColor, setSelColor] = useState(null);
  const [selSize, setSelSize] = useState(null);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [orderStage, setOrderStage] = useState("form");
  const [customer, setCustomer] = useState({ name: "", phone: "", qty: 1 });
  const [pendingOrder, setPendingOrder] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const [adminOpen, setAdminOpen] = useState(false);
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState(false);
  const [adminTab, setAdminTab] = useState("orders");
  const [orders, setOrders] = useState([]);
  const [editingSettings, setEditingSettings] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const keys = await sList("item:");
    if (keys.length === 0) {
      const id = genId();
      const full = { id, ...SEED, createdAt: Date.now() };
      await sSet(`item:${id}`, full);
      setProducts([full]);
      setActiveId(id);
    } else {
      const list = [];
      for (const k of keys) { const v = await sGet(k); if (v) list.push(v); }
      list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setProducts(list);
      setActiveId((prev) => prev && list.find((p) => p.id === prev) ? prev : (list[0]?.id || null));
    }
    const s = await sGet("settings");
    if (s) setSettings(s);
    setLoading(false);
  }, []);

  const loadOrders = useCallback(async () => {
    const keys = await sList("order:");
    const list = [];
    for (const k of keys) { const v = await sGet(k); if (v) list.push(v); }
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    setOrders(list);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (adminOpen && adminAuthed && adminTab === "orders") loadOrders(); }, [adminOpen, adminAuthed, adminTab, loadOrders]);

  const active = products.find((p) => p.id === activeId) || null;
  useEffect(() => {
    setSelColor(active?.colors?.[0] || null);
    setSelSize(active?.sizes?.[0] || null);
  }, [activeId]);

  const idx = products.findIndex((p) => p.id === activeId);
  const goPrev = () => { if (idx > 0) setActiveId(products[idx - 1].id); };
  const goNext = () => { if (idx < products.length - 1) setActiveId(products[idx + 1].id); };

  const saveProduct = async (form) => {
    const id = form.id || genId();
    const full = {
      id, name: form.name.trim(), price: Number(form.price) || 0,
      description: form.description.trim(), imageUrl: form.imageUrl.trim(),
      colors: form.colors.split(",").map((s) => s.trim()).filter(Boolean),
      sizes: form.sizes.split(",").map((s) => s.trim()).filter(Boolean),
      createdAt: form.createdAt || Date.now(),
    };
    await sSet(`item:${id}`, full);
    setEditing(null); setActiveId(id); load();
  };
  const deleteProduct = async (id) => {
    await sDelete(`item:${id}`);
    if (activeId === id) setActiveId(null);
    load();
  };
  const saveSettings = async (s) => {
    await sSet("settings", s);
    setSettings(s);
    setEditingSettings(false);
  };

  const startCheckout = () => {
    setCustomer({ name: "", phone: "", qty: 1 });
    setOrderStage("form");
    setCheckout(true);
  };
  const goToPay = () => {
    if (!customer.name.trim() || !customer.phone.trim()) return;
    setOrderStage("pay");
  };
  const confirmTransferred = async () => {
    const id = genId();
    const order = {
      id, productName: active.name, color: selColor, size: selSize,
      qty: customer.qty, unitPrice: active.price, total: active.price * customer.qty,
      customer: { name: customer.name, phone: customer.phone },
      status: "Шалгагдаж байна", createdAt: Date.now(),
    };
    await sSet(`order:${id}`, order);
    setPendingOrder(order);
    setOrderStage("pending");
  };
  const closeCheckout = () => {
    setCheckout(false); setOrderStage("form"); setPendingOrder(null);
  };

  const tryLogin = () => {
    if (pin === ADMIN_PIN) { setAdminAuthed(true); setPinError(false); setPin(""); }
    else setPinError(true);
  };
  const updateOrderStatus = async (order, status) => {
    await sSet(`order:${order.id}`, { ...order, status });
    loadOrders();
  };

  const qrUrl = (data) => `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&color=15-14-12&bgcolor=243-238-228&data=${encodeURIComponent(data)}`;

  return (
    <div style={styles.app}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Jost:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        body { 
          margin: 0; 
          background-color: #050505;
          /* ЭНД ТАНЫ ЗУРАГ БАЙНА */
          background-image: url('/image.png');
          background-size: cover;
          background-position: center top;
          background-attachment: fixed;
        }
        button { font-family: inherit; cursor: pointer; }
        input, textarea { font-family: inherit; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .fade-up { animation: fadeUp 0.35s ease both; }
        .fade-in { animation: fadeIn 0.25s ease both; }
        ::selection { background: #C9A45C; color: #15140F; }
      `}</style>

      <div style={styles.header}>
        <span style={styles.wordmark}>{active ? active.name.split(" ")[0] : "Дэлгүүр"}</span>
        <div style={{ display: "flex", gap: 8 }}>
          {active && <button style={styles.iconBtn} onClick={() => setEditing(active)}><Pencil size={15} color="#C9A45C" /></button>}
          <button style={styles.iconBtn} onClick={() => setEditing("new")}><Plus size={17} color="#C9A45C" /></button>
          <button style={styles.iconBtn} onClick={() => setAdminOpen(true)}><Lock size={15} color="#C9A45C" /></button>
        </div>
      </div>

      {loading && <p style={styles.emptyText}>Ачааллаж байна...</p>}

      {!loading && !active && (
        <div style={styles.emptyState}>
          <Package size={30} color="#7A7468" />
          <p style={styles.emptyText}>Бараа алга байна. Дээрх + товчоор нэмнэ үү.</p>
        </div>
      )}

      {active && (
        <div key={active.id} className="fade-up">
          <div style={styles.imgWrap} onClick={() => active.imageUrl && setZoom(true)}>
            {active.imageUrl ? (
              <>
                <img src={active.imageUrl} alt={active.name} style={styles.img} />
                <div style={styles.zoomHint}><ZoomIn size={13} /> Томруулж харах</div>
              </>
            ) : (
              <div style={styles.imgPlaceholder}>
                <span style={{ fontFamily: "Cormorant Garamond, serif", fontSize: 52, color: "#4A463C" }}>{active.name.charAt(0)}</span>
              </div>
            )}
          </div>

          {products.length > 1 && (
            <div style={styles.pager}>
              <button onClick={goPrev} disabled={idx === 0} style={{ ...styles.pagerBtn, opacity: idx === 0 ? 0.3 : 1 }}><ChevronLeft size={15} color="#EDE8DC" /></button>
              <div style={styles.pagerDots}>
                {products.map((p, i) => <span key={p.id} style={{ ...styles.dot, background: i === idx ? "#C9A45C" : "#3A362E" }} />)}
              </div>
              <button onClick={goNext} disabled={idx === products.length - 1} style={{ ...styles.pagerBtn, opacity: idx === products.length - 1 ? 0.3 : 1 }}><ChevronRight size={15} color="#EDE8DC" /></button>
            </div>
          )}

          <div style={styles.body}>
            <p style={styles.name}>{active.name}</p>
            <p style={styles.price}>{formatPrice(active.price)}</p>

            {active.colors?.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <p style={styles.label}>Өнгө{selColor ? ` · ${selColor}` : ""}</p>
                <div style={styles.swatchRow}>
                  {active.colors.map((c) => (
                    <button key={c} onClick={() => setSelColor(c)} style={{ ...styles.swatch, background: colorSwatch(c), border: selColor === c ? "2px solid #C9A45C" : "1px solid #3A362E" }} aria-label={c}>
                      {selColor === c && <Check size={13} color={["цагаан", "шар", "алтан шар"].includes(c.toLowerCase()) ? "#15140F" : "#EDE8DC"} />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {active.sizes?.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <p style={styles.label}>Размер</p>
                <div style={styles.sizeRow}>
                  {active.sizes.map((s) => (
                    <button key={s} onClick={() => setSelSize(s)} style={{ ...styles.sizeBtn, ...(selSize === s ? styles.sizeBtnActive : {}) }}>{s}</button>
                  ))}
                </div>
              </div>
            )}

            {active.description && (
              <div style={{ marginTop: 20 }}>
                <p style={styles.label}>Тайлбар</p>
                <p style={styles.desc}>{active.description}</p>
              </div>
            )}

            <button onClick={startCheckout} style={styles.orderBtn}>Захиалах</button>

            {products.length > 1 && (
              <button onClick={() => deleteProduct(active.id)} style={styles.deleteLink}><Trash2 size={12} /> Энэ барааг устгах</button>
            )}
          </div>
        </div>
      )}

      {zoom && active?.imageUrl && (
        <div style={styles.zoomOverlay} className="fade-in" onClick={() => setZoom(false)}>
          <img src={active.imageUrl} alt={active.name} style={styles.zoomImg} />
          <button style={styles.zoomClose} onClick={() => setZoom(false)}><X size={20} color="#EDE8DC" /></button>
        </div>
      )}

      {editing && <EditForm product={editing === "new" ? null : editing} onSave={saveProduct} onClose={() => setEditing(null)} />}

      {checkout && active && (
        <div style={styles.overlay} onClick={closeCheckout}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()} className="fade-up">
            {orderStage === "form" && (
              <>
                <div style={styles.modalHeader}><p style={styles.modalTitle}>Захиалгын мэдээлэл</p><button onClick={closeCheckout} style={styles.iconBtnLight}><X size={16} color="#EDE8DC" /></button></div>
                <div style={styles.modalBody}>
                  <p style={styles.checkoutSummary}>{active.name}{selColor ? ` · ${selColor}` : ""}{selSize ? ` · ${selSize}` : ""}</p>
                  <label style={styles.formLabel}>Овог нэр</label>
                  <input style={styles.field} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Нэрээ бичнэ үү" />
                  <label style={styles.formLabel}>Утасны дугаар</label>
                  <input style={styles.field} value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="99XXXXXX" />
                  <label style={styles.formLabel}>Тоо ширхэг</label>
                  <div style={styles.qtyRow}>
                    <button onClick={() => setCustomer({ ...customer, qty: Math.max(1, customer.qty - 1) })} style={styles.qtyBtn}>−</button>
                    <span style={styles.qtyNum}>{customer.qty}</span>
                    <button onClick={() => setCustomer({ ...customer, qty: customer.qty + 1 })} style={styles.qtyBtn}>+</button>
                  </div>
                  <div style={styles.totalRow}>
                    <span style={styles.totalLabel}>Нийт дүн</span>
                    <span style={styles.totalValue}>{formatPrice(active.price * customer.qty)}</span>
                  </div>
                </div>
                <div style={styles.modalFooter}>
                  <button onClick={closeCheckout} style={styles.secondaryBtn}>Цуцлах</button>
                  <button onClick={goToPay} style={styles.primaryBtn} disabled={!customer.name.trim() || !customer.phone.trim()}>Үргэлжлүүлэх</button>
                </div>
              </>
            )}

            {orderStage === "pay" && (
              <>
                <div style={styles.modalHeader}><p style={styles.modalTitle}>Дансаар шилжүүлэх</p><button onClick={closeCheckout} style={styles.iconBtnLight}><X size={16} color="#EDE8DC" /></button></div>
                <div style={styles.modalBody}>
                  <div style={styles.qrWrap}>
                    <img src={qrUrl(`${settings.bankName} ${settings.accountNumber} ${settings.accountHolder} ${active.price * customer.qty}`)} alt="QR" style={styles.qrImg} />
                  </div>
                  <div style={styles.bankCard}>
                    <BankRow label="Банк" value={settings.bankName} />
                    <BankRow label="Дансны дугаар" value={settings.accountNumber} copyable />
                    <BankRow label="Хүлээн авагч" value={settings.accountHolder} />
                    <BankRow label="Дүн" value={formatPrice(active.price * customer.qty)} highlight />
                  </div>
                  <p style={styles.payNote}>Дээрх дансанд шилжүүлгээ хийгээд, "Шилжүүлсэн" товч дарна уу.</p>
                </div>
                <div style={styles.modalFooter}>
                  <button onClick={() => setOrderStage("form")} style={styles.secondaryBtn}>Буцах</button>
                  <button onClick={confirmTransferred} style={styles.primaryBtn}>Шилжүүлсэн</button>
                </div>
              </>
            )}

            {orderStage === "pending" && pendingOrder && (
              <div style={{ padding: "40px 24px", textAlign: "center" }}>
                <div style={styles.pendingIcon}><Clock size={26} color="#C9A45C" /></div>
                <p style={styles.pendingTitle}>Захиалга хүлээгдэж байна</p>
                <p style={styles.pendingSub}>Захиалгын дугаар: <span style={{ fontFamily: "IBM Plex Mono, monospace", color: "#C9A45C" }}>{pendingOrder.id.toUpperCase()}</span></p>
                <button onClick={closeCheckout} style={{ ...styles.primaryBtn, marginTop: 20 }}>Хаах</button>
              </div>
            )}
          </div>
        </div>
      )}

      {adminOpen && !adminAuthed && (
        <div style={styles.overlay} onClick={() => setAdminOpen(false)}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}><p style={styles.modalTitle}>Админ нэвтрэх</p><button onClick={() => setAdminOpen(false)} style={styles.iconBtnLight}><X size={16} color="#EDE8DC" /></button></div>
            <div style={{ padding: "8px 20px 24px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} onKeyDown={(e) => e.key === "Enter" && tryLogin()} placeholder="PIN код" style={{ ...styles.field, textAlign: "center", letterSpacing: 4, maxWidth: 180 }} />
              {pinError && <p style={{ color: "#A65B2E", fontSize: 12, margin: "-4px 0 10px" }}>Буруу PIN код</p>}
              <button onClick={tryLogin} style={styles.primaryBtn}>Нэвтрэх</button>
            </div>
          </div>
        </div>
      )}

      {adminOpen && adminAuthed && (
        <div style={styles.overlay}>
          <div style={{ ...styles.modal, maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <p style={styles.modalTitle}>Админ самбар</p>
              <button onClick={() => { setAdminOpen(false); setAdminAuthed(false); }} style={styles.iconBtnLight}><LogOut size={15} color="#EDE8DC" /></button>
            </div>
            <div style={styles.adminTabs}>
              <button onClick={() => setAdminTab("orders")} style={{ ...styles.adminTab, ...(adminTab === "orders" ? styles.adminTabActive : {}) }}><ClipboardList size={13} /> Захиалга</button>
              <button onClick={() => setAdminTab("settings")} style={{ ...styles.adminTab, ...(adminTab === "settings" ? styles.adminTabActive : {}) }}><Landmark size={13} /> Данс</button>
            </div>
            <div style={styles.modalBody}>
              {adminTab === "orders" && (
                orders.length === 0 ? <p style={styles.emptyText}>Захиалга алга байна.</p> :
                orders.map((o) => (
                  <div key={o.id} style={styles.orderCard}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <p style={styles.orderId}>#{o.id.toUpperCase()}</p>
                      <span style={{ ...styles.statusBadge, ...(o.status === "Баталгаажсан" ? styles.statusOk : o.status === "Цуцлагдсан" ? styles.statusCancel : styles.statusPending) }}>{o.status}</span>
                    </div>
                    <p style={styles.orderLine}>{o.productName}{o.color ? ` · ${o.color}` : ""}{o.size ? ` · ${o.size}` : ""} × {o.qty}</p>
                    <p style={styles.orderLine}>{o.customer.name} · {o.customer.phone}</p>
                    <p style={styles.orderTotal}>{formatPrice(o.total)}</p>
                    {o.status === "Шалгагдаж байна" && (
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button onClick={() => updateOrderStatus(o, "Баталгаажсан")} style={styles.confirmBtn}><CheckCircle2 size={13} /> Баталгаажуулах</button>
                        <button onClick={() => updateOrderStatus(o, "Цуцлагдсан")} style={styles.cancelBtn}>Цуцлах</button>
                      </div>
                    )}
                  </div>
                ))
              )}
              {adminTab === "settings" && <SettingsForm settings={settings} onSave={saveSettings} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BankRow({ label, value, copyable, highlight }) {
  const [copied, setCopied] = useState(false);
  const doCopy = () => {
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <div style={styles.bankRow}>
      <span style={styles.bankRowLabel}>{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ ...styles.bankRowValue, ...(highlight ? { color: "#C9A45C", fontSize: 16, fontWeight: 700 } : {}) }}>{value}</span>
        {copyable && <button onClick={doCopy} style={styles.copyBtn}>{copied ? <Check size={13} color="#C9A45C" /> : <Copy size={13} color="#7A7468" />}</button>}
      </div>
    </div>
  );
}

function SettingsForm({ settings, onSave }) {
  const [form, setForm] = useState(settings);
  return (
    <div>
      <label style={styles.formLabel}>Банкны нэр</label>
      <input style={styles.field} value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
      <label style={styles.formLabel}>Дансны дугаар</label>
      <input style={styles.field} value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
      <label style={styles.formLabel}>Хүлээн авагчийн нэр</label>
      <input style={styles.field} value={form.accountHolder} onChange={(e) => setForm({ ...form, accountHolder: e.target.value })} />
      <button onClick={() => onSave(form)} style={{ ...styles.primaryBtn, width: "100%", justifyContent: "center", marginTop: 6 }}>Хадгалах</button>
    </div>
  );
}

function EditForm({ product, onSave, onClose }) {
  const [form, setForm] = useState(product ? { ...product, colors: (product.colors || []).join(", "), sizes: (product.sizes || []).join(", ") } : { name: "", price: "", description: "", imageUrl: "", colors: "", sizes: "" });
  const set = (k, v) => setForm({ ...form, [k]: v });
  const valid = form.name.trim().length > 0;
  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}><p style={styles.modalTitle}>{product ? "Бараа засах" : "Шинэ бараа"}</p><button onClick={onClose} style={styles.iconBtnLight}><X size={16} color="#EDE8DC" /></button></div>
        <div style={styles.modalBody}>
          <label style={styles.formLabel}>Барааны нэр</label>
          <input style={styles.field} value={form.name} onChange={(e) => set("name", e.target.value)} />
          <label style={styles.formLabel}>Үнэ (₮)</label>
          <input type="number" style={styles.field} value={form.price} onChange={(e) => set("price", e.target.value)} />
          <label style={styles.formLabel}>Зураг (URL)</label>
          <input style={styles.field} value={form.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} />
          <label style={styles.formLabel}>Өнгө</label>
          <input style={styles.field} value={form.colors} onChange={(e) => set("colors", e.target.value)} />
          <label style={styles.formLabel}>Размер</label>
          <input style={styles.field} value={form.sizes} onChange={(e) => set("sizes", e.target.value)} />
          <label style={styles.formLabel}>Тайлбар</label>
          <textarea style={{ ...styles.field, height: 80, resize: "none" }} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        <div style={styles.modalFooter}>
          <button onClick={onClose} style={styles.secondaryBtn}>Цуцлах</button>
          <button onClick={() => valid && onSave(form)} style={{ ...styles.primaryBtn, opacity: valid ? 1 : 0.5 }} disabled={!valid}>Хадгалах</button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  // Апп-ын арын дэвсгэрийг бага зэрэг тунгалаг болгож, цаанах зураг харагдахаар хийсэн
  app: { fontFamily: "Jost, sans-serif", background: "rgba(21, 20, 15, 0.75)", backdropFilter: "blur(5px)", minHeight: "100vh", color: "#EDE8DC", maxWidth: 420, margin: "0 auto", position: "relative" },
  header: { background: "rgba(28, 26, 20, 0.8)", backdropFilter: "blur(10px)", padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 10, borderBottom: "1px solid rgba(43, 40, 34, 0.5)" },
  wordmark: { fontFamily: "Cormorant Garamond, serif", fontWeight: 600, fontSize: 20, letterSpacing: 0.5, color: "#EDE8DC", textTransform: "capitalize" },
  iconBtn: { background: "rgba(201,164,92,0.1)", border: "1px solid #2B2822", borderRadius: 9, width: 33, height: 33, display: "flex", alignItems: "center", justifyContent: "center" },
  iconBtnLight: { background: "rgba(255,255,255,0.06)", border: "1px solid #3A362E", borderRadius: 8, width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center" },
  emptyState: { display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "60px 20px" },
  emptyText: { fontSize: 13, color: "#7A7468", textAlign: "center", padding: "20px" },
  imgWrap: { width: "100%", aspectRatio: "1", background: "rgba(28, 26, 20, 0.6)", position: "relative", cursor: "zoom-in" },
  img: { width: "100%", height: "100%", objectFit: "cover" },
  imgPlaceholder: { width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" },
  zoomHint: { position: "absolute", bottom: 10, right: 10, background: "rgba(21,20,15,0.75)", color: "#EDE8DC", fontSize: 10.5, padding: "5px 9px", borderRadius: 20, display: "flex", alignItems: "center", gap: 4, border: "1px solid rgba(201,164,92,0.3)" },
  zoomOverlay: { position: "fixed", inset: 0, background: "rgba(10,9,7,0.94)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center" },
  zoomImg: { maxWidth: "94%", maxHeight: "88%", objectFit: "contain", borderRadius: 4 },
  zoomClose: { position: "absolute", top: 20, right: 20, background: "rgba(255,255,255,0.08)", border: "1px solid #3A362E", borderRadius: 20, width: 38, height: 38, display: "flex", alignItems: "center", justifyContent: "center" },
  pager: { display: "flex", alignItems: "center", justifyContent: "center", gap: 14, padding: "10px 0" },
  pagerBtn: { background: "rgba(28, 26, 20, 0.8)", border: "1px solid #2B2822", borderRadius: 8, width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center" },
  pagerDots: { display: "flex", gap: 5 },
  dot: { width: 5, height: 5, borderRadius: "50%" },
  body: { padding: "10px 20px 36px" },
  name: { fontFamily: "Cormorant Garamond, serif", fontSize: 26, fontWeight: 600, margin: "8px 0 3px", letterSpacing: 0.3 },
  price: { fontFamily: "IBM Plex Mono, monospace", fontSize: 18, fontWeight: 500, color: "#C9A45C", margin: 0 },
  label: { fontSize: 11, fontWeight: 600, color: "#8A8478", textTransform: "uppercase", letterSpacing: 1.2, margin: "0 0 9px" },
  swatchRow: { display: "flex", gap: 10, flexWrap: "wrap" },
  swatch: { width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" },
  sizeRow: { display: "flex", gap: 8, flexWrap: "wrap" },
  sizeBtn: { minWidth: 40, padding: "8px 12px", borderRadius: 4, border: "1px solid #2B2822", background: "rgba(28, 26, 20, 0.8)", fontSize: 13, fontWeight: 500, color: "#B8B2A4" },
  sizeBtnActive: { background: "#C9A45C", borderColor: "#C9A45C", color: "#15140F" },
  desc: { fontSize: 13.5, color: "#B8B2A4", lineHeight: 1.6, margin: 0, fontWeight: 300 },
  orderBtn: { width: "100%", marginTop: 28, background: "#C9A45C", color: "#15140F", border: "none", borderRadius: 4, padding: "14px 0", fontSize: 13.5, fontWeight: 600, letterSpacing: 1.5, textTransform: "uppercase" },
  deleteLink: { display: "flex", alignItems: "center", gap: 5, background: "none", border: "none", color: "#A65B2E", fontSize: 11.5, marginTop: 20, padding: 0 },
  overlay: { position: "fixed", inset: 0, background: "rgba(10,9,7,0.7)", backdropFilter: "blur(3px)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 50 },
  modal: { background: "#1C1A14", width: "100%", maxWidth: 420, borderRadius: "18px 18px 0 0", maxHeight: "88vh", display: "flex", flexDirection: "column", border: "1px solid #2B2822", borderBottom: "none" },
  modalHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px 10px", borderBottom: "1px solid #2B2822" },
  modalTitle: { fontFamily: "Cormorant Garamond, serif", fontSize: 18, fontWeight: 600, margin: 0, color: "#EDE8DC" },
  modalBody: { padding: "14px 18px", overflowY: "auto" },
  modalFooter: { display: "flex", gap: 10, padding: 16, borderTop: "1px solid #2B2822" },
  formLabel: { fontSize: 10.5, fontWeight: 600, color: "#8A8478", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 5, display: "block" },
  field: { width: "100%", padding: "11px 13px", borderRadius: 6, border: "1px solid #2B2822", background: "#15140F", color: "#EDE8DC", fontSize: 14, marginBottom: 12 },
  primaryBtn: { display: "flex", alignItems: "center", gap: 6, background: "#C9A45C", color: "#15140F", border: "none", borderRadius: 6, padding: "12px 18px", fontSize: 13.5, fontWeight: 700, flex: 1, justifyContent: "center" },
  secondaryBtn: { flex: 1, background: "transparent", border: "1px solid #3A362E", borderRadius: 6, padding: "11px 0", fontSize: 13.5, fontWeight: 500, color: "#B8B2A4" },
  checkoutSummary: { fontSize: 13, color: "#C9A45C", marginBottom: 14, fontWeight: 500 },
  qtyRow: { display: "flex", alignItems: "center", gap: 14, marginBottom: 14 },
  qtyBtn: { width: 30, height: 30, borderRadius: 6, border: "1px solid #2B2822", background: "#15140F", color: "#EDE8DC", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" },
  qtyNum: { fontSize: 15, fontWeight: 600, minWidth: 16, textAlign: "center" },
  totalRow: { display: "flex", justifyContent: "space-between", borderTop: "1px solid #2B2822", paddingTop: 12, marginTop: 6 },
  totalLabel: { fontSize: 12.5, color: "#8A8478" },
  totalValue: { fontFamily: "IBM Plex Mono, monospace", fontSize: 16, fontWeight: 700, color: "#C9A45C" },
  qrWrap: { display: "flex", justifyContent: "center", marginBottom: 16 },
  qrImg: { borderRadius: 8, border: "1px solid #2B2822" },
  bankCard: { background: "#15140F", border: "1px solid #2B2822", borderRadius: 8, padding: "4px 14px" },
  bankRow: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #2B2822" },
  bankRowLabel: { fontSize: 12, color: "#8A8478" },
  bankRowValue: { fontFamily: "IBM Plex Mono, monospace", fontSize: 13.5, color: "#EDE8DC" },
  copyBtn: { background: "none", border: "none", padding: 2, display: "flex" },
  payNote: { fontSize: 12, color: "#8A8478", lineHeight: 1.6, marginTop: 14 },
  pendingIcon: { width: 56, height: 56, borderRadius: "50%", background: "rgba(201,164,92,0.12)", border: "1px solid #2B2822", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" },
  pendingTitle: { fontFamily: "Cormorant Garamond, serif", fontSize: 19, fontWeight: 600, margin: "0 0 6px" },
  pendingSub: { fontSize: 12.5, color: "#8A8478", margin: "0 0 12px" },
  adminTabs: { display: "flex", gap: 8, padding: "12px 18px 0" },
  adminTab: { flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 0", borderRadius: 6, border: "1px solid #2B2822", background: "#15140F", fontSize: 12.5, fontWeight: 500, color: "#8A8478" },
  adminTabActive: { background: "#C9A45C", borderColor: "#C9A45C", color: "#15140F" },
  orderCard: { background: "#15140F", border: "1px solid #2B2822", borderRadius: 8, padding: 12, marginBottom: 10 },
  orderId: { fontFamily: "IBM Plex Mono, monospace", fontSize: 12, fontWeight: 700, color: "#C9A45C", margin: 0 },
  orderLine: { fontSize: 12, color: "#B8B2A4", margin: "3px 0" },
  orderTotal: { fontFamily: "IBM Plex Mono, monospace", fontSize: 14, fontWeight: 700, color: "#EDE8DC", margin: "4px 0 0" },
  statusBadge: { fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 6, height: "fit-content" },
  statusPending: { background: "rgba(201,164,92,0.15)", color: "#C9A45C" },
  statusOk: { background: "rgba(90,120,90,0.2)", color: "#8FBF8F" },
  statusCancel: { background: "rgba(166,91,46,0.2)", color: "#C98F6E" },
  confirmBtn: { flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, background: "#3A4F3C", color: "#B7E0B7", border: "none", borderRadius: 6, padding: "8px 0", fontSize: 11.5, fontWeight: 600 },
  cancelBtn: { flex: 1, background: "transparent", border: "1px solid #3A362E", color: "#8A8478", borderRadius: 6, padding: "8px 0", fontSize: 11.5, fontWeight: 500 },
};
