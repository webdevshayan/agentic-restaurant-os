"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { Button, Card, ErrorNote, Loading, SectionTitle } from "@/components/ui";
import { cn } from "@/lib/status";
import { money } from "@/lib/format";

interface PublicItem {
  id: string;
  name: string;
  description: string;
  price: number;
  isAvailable: boolean;
  categoryId: string;
}

interface PublicCategory {
  id: string;
  name: string;
  items: PublicItem[];
}

interface CartLine {
  item: PublicItem;
  qty: number;
}

interface PlacedOrder {
  code: string;
  total: number;
  table: { name: string } | null;
  type: string;
}

export default function MenuPage() {
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [activeCat, setActiveCat] = useState<string>("all");
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [orderType, setOrderType] = useState<"takeout" | "dine_in">("takeout");
  const [tables, setTables] = useState<{ id: string; name: string; seats: number; zone: string }[]>([]);
  const [tableId, setTableId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  async function loadMenu() {
    setError("");
    try {
      const res = await fetch("/api/menu");
      if (!res.ok) throw new Error("Could not load the menu.");
      const data = (await res.json()) as { categories: PublicCategory[] };
      setCategories(data.categories);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the menu.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMenu();
  }, []);

  useEffect(() => {
    if (orderType !== "dine_in") return;
    fetch("/api/tables?status=available")
      .then((r) => r.json())
      .then((d: { tables: typeof tables }) => setTables(d.tables))
      .catch(() => setTables([]));
  }, [orderType]);

  const visibleItems = useMemo(() => {
    if (activeCat === "all") return categories.flatMap((c) => c.items);
    return categories.find((c) => c.id === activeCat)?.items ?? [];
  }, [categories, activeCat]);

  const cartLines = Object.values(cart);
  const cartCount = cartLines.reduce((a, l) => a + l.qty, 0);
  const subtotal = cartLines.reduce((a, l) => a + l.item.price * l.qty, 0);
  const tax = Math.round(subtotal * 8) / 100;
  const total = subtotal + tax;

  function addToCart(item: PublicItem) {
    setPlaced(null);
    setCart((prev) => {
      const line = prev[item.id];
      return {
        ...prev,
        [item.id]: { item, qty: (line?.qty ?? 0) + 1 },
      };
    });
  }

  function setQty(itemId: string, qty: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[itemId];
      else next[itemId] = { ...next[itemId], qty };
      return next;
    });
  }

  async function placeOrder(): Promise<boolean> {
    if (cartLines.length === 0) return false;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: orderType,
          tableId: orderType === "dine_in" ? tableId : null,
          customerName: customerName || null,
          items: cartLines.map((l) => ({ menuItemId: l.item.id, qty: l.qty })),
        }),
      });
      const data = (await res.json()) as {
        order?: PlacedOrder;
        error?: string;
      };
      if (!res.ok || !data.order) {
        throw new Error(data.error ?? "Could not place the order.");
      }
      setPlaced(data.order);
      setCart({});
      setCustomerName("");
      setTableId("");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not place the order.");
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-6xl px-4 py-10"><Loading text="Loading menu..." /></div>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-28 sm:pb-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
          Order from Jasper&apos;s Kitchen
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Takeout or dine-in. Place an order and you&apos;ll get a code to track
          it live at <span className="font-medium">/track</span>.
        </p>
      </header>

      {error ? (
        <div className="mb-4">
          <ErrorNote message={error} onRetry={loadMenu} />
        </div>
      ) : null}

      {placed ? (
        <Card className="mb-6 border-emerald-300 bg-emerald-50">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
              <Check className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-emerald-900">
                Order placed — your code is {placed.code}
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                {placed.type === "dine_in"
                  ? `Table ${placed.table?.name ?? "-"}`
                  : "Takeout"}{" "}
                · Total {money(placed.total)}. The kitchen has your ticket.
              </p>
              <Link
                href={`/track/${placed.code}`}
                className="mt-3 inline-flex min-h-[40px] items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600"
              >
                Track order {placed.code}
              </Link>
            </div>
            <button
              type="button"
              className="ml-auto text-emerald-700 hover:text-emerald-900"
              onClick={() => setPlaced(null)}
              aria-label="Dismiss confirmation"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </Card>
      ) : null}

      {/* Category chips */}
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: "all", name: "All" }, ...categories].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveCat(c.id)}
            className={cn(
              "min-h-[36px] shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              activeCat === c.id
                ? "bg-stone-900 text-white"
                : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-100",
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <SectionTitle
            title="Menu"
            subtitle={`${visibleItems.length} items`}
          />
          <ul className="grid gap-3 sm:grid-cols-2">
            {visibleItems.map((item) => {
              const inCart = cart[item.id]?.qty ?? 0;
              return (
                <li key={item.id}>
                  <Card className="flex h-full flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-medium text-stone-900">{item.name}</h3>
                        <p className="mt-1 text-sm leading-snug text-stone-500">
                          {item.description}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-stone-900">
                        {money(item.price)}
                      </span>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      {item.isAvailable ? (
                        inCart > 0 ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              className="grid h-9 w-9 place-items-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                              onClick={() => setQty(item.id, inCart - 1)}
                              aria-label={`Remove one ${item.name} from cart`}
                            >
                              <Minus className="h-4 w-4" aria-hidden />
                            </button>
                            <span className="w-6 text-center text-sm font-semibold">
                              {inCart}
                            </span>
                            <button
                              type="button"
                              className="grid h-9 w-9 place-items-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                              onClick={() => setQty(item.id, inCart + 1)}
                              aria-label={`Add one ${item.name} to cart`}
                            >
                              <Plus className="h-4 w-4" aria-hidden />
                            </button>
                          </div>
                        ) : (
                          <Button onClick={() => addToCart(item)} className="px-4 py-2">
                            <Plus className="h-4 w-4" aria-hidden /> Add
                          </Button>
                        )
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-500 ring-1 ring-inset ring-stone-200">
                          Sold out
                        </span>
                      )}
                      {inCart > 0 ? (
                        <span className="text-xs font-medium text-stone-500">
                          {inCart} in cart
                        </span>
                      ) : null}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Cart sidebar (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-20">
            <CartPanel
              lines={cartLines}
              subtotal={subtotal}
              tax={tax}
              total={total}
              orderType={orderType}
              setOrderType={setOrderType}
              tables={tables}
              tableId={tableId}
              setTableId={setTableId}
              customerName={customerName}
              setCustomerName={setCustomerName}
              setQty={setQty}
              placeOrder={placeOrder}
              submitting={submitting}
            />
          </div>
        </aside>
      </div>

      {/* Mobile cart bar + drawer */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <Button
          className="w-full"
          onClick={() => setCartOpen(true)}
          disabled={cartCount === 0}
        >
          <ShoppingBag className="h-4 w-4" aria-hidden />
          View cart ({cartCount}) · {money(total)}
        </Button>
      </div>

      {cartOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            className="absolute inset-0 bg-stone-900/40"
            aria-label="Close cart"
            onClick={() => setCartOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white p-4 scroll-thin">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-stone-900">Your cart</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
                aria-label="Close cart"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <CartPanel
              lines={cartLines}
              subtotal={subtotal}
              tax={tax}
              total={total}
              orderType={orderType}
              setOrderType={setOrderType}
              tables={tables}
              tableId={tableId}
              setTableId={setTableId}
              customerName={customerName}
              setCustomerName={setCustomerName}
              setQty={setQty}
              placeOrder={placeOrder}
              submitting={submitting}
              onDone={() => setCartOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CartPanel({
  lines,
  subtotal,
  tax,
  total,
  orderType,
  setOrderType,
  tables,
  tableId,
  setTableId,
  customerName,
  setCustomerName,
  setQty,
  placeOrder,
  submitting,
  onDone,
}: {
  lines: { item: PublicItem; qty: number }[];
  subtotal: number;
  tax: number;
  total: number;
  orderType: "takeout" | "dine_in";
  setOrderType: (t: "takeout" | "dine_in") => void;
  tables: { id: string; name: string; seats: number; zone: string }[];
  tableId: string;
  setTableId: (v: string) => void;
  customerName: string;
  setCustomerName: (v: string) => void;
  setQty: (id: string, qty: number) => void;
  placeOrder: () => Promise<boolean>;
  submitting: boolean;
  onDone?: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="max-h-56 space-y-2 overflow-y-auto scroll-thin" aria-label="Cart items">
        {lines.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-500">
            Your cart is empty — add something tasty.
          </p>
        ) : (
          lines.map((l) => (
            <div
              key={l.item.id}
              className="flex items-center gap-2 rounded-lg border border-stone-200 p-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-stone-900">
                  {l.item.name}
                </p>
                <p className="text-xs text-stone-500">
                  {money(l.item.price)} x {l.qty}
                </p>
              </div>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-md border border-stone-300 hover:bg-stone-100"
                onClick={() => setQty(l.item.id, l.qty - 1)}
                aria-label={`Decrease ${l.item.name}`}
              >
                <Minus className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-md border border-stone-300 hover:bg-stone-100"
                onClick={() => setQty(l.item.id, l.qty + 1)}
                aria-label={`Increase ${l.item.name}`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-md text-stone-400 hover:bg-red-50 hover:text-red-600"
                onClick={() => setQty(l.item.id, 0)}
                aria-label={`Remove ${l.item.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="space-y-1.5 border-t border-stone-200 pt-3 text-sm">
        <div className="flex justify-between text-stone-600">
          <span>Subtotal</span>
          <span>{money(subtotal)}</span>
        </div>
        <div className="flex justify-between text-stone-600">
          <span>Tax (8%)</span>
          <span>{money(tax)}</span>
        </div>
        <div className="flex justify-between font-semibold text-stone-900">
          <span>Total</span>
          <span>{money(total)}</span>
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-wider text-stone-400">
          Order type
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {(["takeout", "dine_in"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={cn(
                "min-h-[40px] rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                orderType === t
                  ? "border-stone-900 bg-stone-900 text-white"
                  : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100",
              )}
            >
              {t === "takeout" ? "Takeout" : "Dine-in"}
            </button>
          ))}
        </div>
        {orderType === "dine_in" ? (
          <label className="block text-sm">
            <span className="mb-1 block text-stone-600">Table</span>
            <select
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">Select an available table...</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.seats} seats · {t.zone}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </fieldset>

      <label className="block text-sm">
        <span className="mb-1 block text-stone-600">Name (optional)</span>
        <input
          type="text"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="For the order ticket"
          className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm"
          maxLength={60}
        />
      </label>

      <Button
        className="w-full"
        onClick={async () => {
          const done = await placeOrder();
          if (done) onDone?.();
        }}
        disabled={submitting || lines.length === 0 || (orderType === "dine_in" && !tableId)}
      >
        {submitting ? "Placing order..." : `Place order · ${money(total)}`}
      </Button>
      {orderType === "dine_in" && !tableId ? (
        <p className="text-center text-xs text-stone-500">
          Pick a table to place a dine-in order.
        </p>
      ) : null}
    </div>
  );
}
