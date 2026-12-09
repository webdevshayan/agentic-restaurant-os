"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Boxes,
  Package,
  RefreshCw,
  Table2,
  Utensils,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorNote,
  Loading,
  SectionTitle,
} from "@/components/ui";
import { money } from "@/lib/format";
import { cn, TABLE_STATUSES } from "@/lib/status";

type Tab = "menu" | "tables" | "inventory";

interface ManagedItem {
  id: string;
  name: string;
  description: string;
  price: number;
  cost: number;
  isAvailable: boolean;
  category: { id: string; name: string };
}

interface ManagedTable {
  id: string;
  name: string;
  seats: number;
  zone: string;
  status: string;
}

interface ManagedInventory {
  id: string;
  name: string;
  unit: string;
  stockQty: number;
  parLevel: number;
  reorderPoint: number;
  leadTimeDays: number;
  costPerUnit: number;
}

export default function ManagePage() {
  const [tab, setTab] = useState<Tab>("menu");
  const [items, setItems] = useState<ManagedItem[]>([]);
  const [tables, setTables] = useState<ManagedTable[]>([]);
  const [inventory, setInventory] = useState<ManagedInventory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({});
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError("");
    try {
      const [menuRes, tablesRes, invRes] = await Promise.all([
        fetch("/api/menu"),
        fetch("/api/tables"),
        fetch("/api/inventory"),
      ]);
      if (!menuRes.ok || !tablesRes.ok || !invRes.ok) {
        throw new Error("Could not load management data.");
      }
      const menuData = (await menuRes.json()) as {
        categories: { id: string; name: string; items: ManagedItem[] }[];
      };
      const tablesData = (await tablesRes.json()) as { tables: ManagedTable[] };
      const invData = (await invRes.json()) as { items: ManagedInventory[] };

      // Flatten menu items with category attached (menu API omits cost; re-fetch
      // full item data via same endpoint keeps guests safe, cost shown only here
      // would need an internal endpoint — use inventory-style internal listing).
      setItems(menuData.categories.flatMap((c) =>
        c.items.map((i) => ({
          ...i,
          category: { id: c.id, name: c.name },
        })),
      ));
      setTables(tablesData.tables);
      setInventory(invData.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load management data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  function flash(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 2500);
  }

  async function patch(url: string, body: unknown, okMsg: string, key: string) {
    setBusy(key);
    setError("");
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Update failed.");
      await load();
      flash(okMsg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Loading text="Loading management data..." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            <Boxes className="h-7 w-7" aria-hidden /> Manage
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Menu pricing and availability, floor status, and stock levels.
          </p>
        </div>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
        </Button>
      </header>

      {error ? (
        <div className="mb-4">
          <ErrorNote message={error} onRetry={load} />
        </div>
      ) : null}
      {notice ? (
        <div
          role="status"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      <div className="mb-5 inline-flex rounded-lg border border-stone-200 bg-white p-1">
        {(
          [
            { id: "menu", label: "Menu", icon: Utensils },
            { id: "tables", label: "Tables", icon: Table2 },
            { id: "inventory", label: "Inventory", icon: Package },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "inline-flex min-h-[36px] items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
              tab === t.id
                ? "bg-stone-900 text-white"
                : "text-stone-600 hover:bg-stone-100",
            )}
            aria-pressed={tab === t.id}
          >
            <t.icon className="h-4 w-4" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "menu" ? (
        <MenuTab
          items={items}
          busy={busy}
          priceDraft={priceDraft}
          setPriceDraft={setPriceDraft}
          onToggle={(item) =>
            patch(
              `/api/menu-items/${item.id}`,
              { isAvailable: !item.isAvailable },
              `${item.name} ${item.isAvailable ? "marked sold out" : "back on the menu"}.`,
              `avail-${item.id}`,
            )
          }
          onPrice={(item) => {
            const raw = priceDraft[item.id];
            const price = Number(raw);
            if (!raw || !Number.isFinite(price)) {
              setError("Enter a valid price first.");
              return;
            }
            patch(
              `/api/menu-items/${item.id}`,
              { price },
              `${item.name} price set to ${money(price)}.`,
              `price-${item.id}`,
            );
          }}
        />
      ) : null}

      {tab === "tables" ? (
        <TablesTab
          tables={tables}
          busy={busy}
          onStatus={(t, status) =>
            patch(
              `/api/tables/${t.id}`,
              { status },
              `${t.name} set to ${status}.`,
              `table-${t.id}`,
            )
          }
        />
      ) : null}

      {tab === "inventory" ? (
        <InventoryTab
          inventory={inventory}
          busy={busy}
          stockDraft={stockDraft}
          setStockDraft={setStockDraft}
          onSet={(item) => {
            const raw = stockDraft[item.id] ?? String(item.stockQty);
            const qty = Number(raw);
            if (!Number.isFinite(qty) || qty < 0) {
              setError("Enter a valid stock quantity.");
              return;
            }
            patch(
              `/api/inventory/${item.id}`,
              { stockQty: qty },
              `${item.name} stock set to ${qty} ${item.unit}.`,
              `inv-${item.id}`,
            );
          }}
          onReceivePar={(item) =>
            patch(
              `/api/inventory/${item.id}`,
              { stockQty: item.parLevel },
              `${item.name} received up to par (${item.parLevel} ${item.unit}).`,
              `inv-par-${item.id}`,
            )
          }
        />
      ) : null}
    </div>
  );
}

function MenuTab({
  items,
  busy,
  priceDraft,
  setPriceDraft,
  onToggle,
  onPrice,
}: {
  items: ManagedItem[];
  busy: string | null;
  priceDraft: Record<string, string>;
  setPriceDraft: (fn: (prev: Record<string, string>) => Record<string, string>) => void;
  onToggle: (item: ManagedItem) => void;
  onPrice: (item: ManagedItem) => void;
}) {
  const byCategory = items.reduce<Record<string, ManagedItem[]>>((acc, item) => {
    acc[item.category.name] = [...(acc[item.category.name] ?? []), item];
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {Object.entries(byCategory).map(([category, catItems]) => (
        <section key={category}>
          <SectionTitle title={category} subtitle={`${catItems.length} items`} />
          <ul className="space-y-2.5">
            {catItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <div className="min-w-[140px] flex-1">
                  <p className="text-sm font-medium text-stone-900">{item.name}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
                    {item.description}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-stone-500">
                    Price
                    <input
                      type="number"
                      min={0}
                      step={0.25}
                      value={priceDraft[item.id] ?? String(item.price)}
                      onChange={(e) =>
                        setPriceDraft((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      className="ml-2 w-20 rounded-md border border-stone-300 px-2 py-1.5 text-sm"
                      aria-label={`Price for ${item.name}`}
                    />
                  </label>
                  <Button
                    variant="secondary"
                    className="px-3 py-1.5"
                    disabled={busy === `price-${item.id}`}
                    onClick={() => onPrice(item)}
                  >
                    Save
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <Badge status={item.isAvailable ? "available" : "cleaning"}>
                    {item.isAvailable ? "Available" : "Sold out"}
                  </Badge>
                  <Button
                    variant={item.isAvailable ? "secondary" : "primary"}
                    className="px-3 py-1.5"
                    disabled={busy === `avail-${item.id}`}
                    onClick={() => onToggle(item)}
                  >
                    {item.isAvailable ? "Mark sold out" : "Mark available"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TablesTab({
  tables,
  busy,
  onStatus,
}: {
  tables: ManagedTable[];
  busy: string | null;
  onStatus: (t: ManagedTable, status: string) => void;
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tables.map((t) => (
        <li key={t.id} className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-stone-900">{t.name}</p>
              <p className="text-xs text-stone-500">
                {t.seats} seats · {t.zone}
              </p>
            </div>
            <Badge status={t.status} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {TABLE_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy === `table-${t.id}` || t.status === s}
                onClick={() => onStatus(t, s)}
                className={cn(
                  "min-h-[36px] rounded-md border px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-50",
                  t.status === s
                    ? "border-stone-900 bg-stone-900 text-white"
                    : "border-stone-300 bg-white text-stone-600 hover:bg-stone-100",
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

function InventoryTab({
  inventory,
  busy,
  stockDraft,
  setStockDraft,
  onSet,
  onReceivePar,
}: {
  inventory: ManagedInventory[];
  busy: string | null;
  stockDraft: Record<string, string>;
  setStockDraft: (fn: (prev: Record<string, string>) => Record<string, string>) => void;
  onSet: (item: ManagedInventory) => void;
  onReceivePar: (item: ManagedInventory) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white sm:block">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs uppercase tracking-wider text-stone-500">
              <th className="px-4 py-3 font-medium">Ingredient</th>
              <th className="px-4 py-3 font-medium">Stock</th>
              <th className="px-4 py-3 font-medium">Reorder pt.</th>
              <th className="px-4 py-3 font-medium">Par</th>
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {inventory.map((item) => {
              const critical = item.stockQty <= 0;
              const low = !critical && item.stockQty <= item.reorderPoint;
              return (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-stone-900">{item.name}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-stone-700">
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={stockDraft[item.id] ?? String(item.stockQty)}
                      onChange={(e) =>
                        setStockDraft((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      className="w-20 rounded-md border border-stone-300 px-2 py-1.5 text-sm"
                      aria-label={`Stock for ${item.name}`}
                    />{" "}
                    {item.unit}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {item.reorderPoint} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {item.parLevel} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-stone-600">{item.leadTimeDays}d</td>
                  <td className="px-4 py-3">
                    <Badge status={critical ? "cancelled" : low ? "open" : "done"}>
                      {critical ? "Out" : low ? "Low" : "OK"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        className="px-3 py-1.5"
                        disabled={busy === `inv-${item.id}`}
                        onClick={() => onSet(item)}
                      >
                        Set
                      </Button>
                      <Button
                        className="px-3 py-1.5"
                        disabled={busy === `inv-par-${item.id}`}
                        onClick={() => onReceivePar(item)}
                      >
                        Receive par
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-3 sm:hidden">
        {inventory.map((item) => {
          const critical = item.stockQty <= 0;
          const low = !critical && item.stockQty <= item.reorderPoint;
          return (
            <li key={item.id} className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-stone-900">{item.name}</p>
                <Badge status={critical ? "cancelled" : low ? "open" : "done"}>
                  {critical ? "Out" : low ? "Low" : "OK"}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-stone-500">
                Stock {item.stockQty} {item.unit} · reorder at {item.reorderPoint} ·
                par {item.parLevel} {item.unit} · lead {item.leadTimeDays}d
              </p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={stockDraft[item.id] ?? String(item.stockQty)}
                  onChange={(e) =>
                    setStockDraft((prev) => ({
                      ...prev,
                      [item.id]: e.target.value,
                    }))
                  }
                  className="w-24 rounded-md border border-stone-300 px-2 py-1.5 text-sm"
                  aria-label={`Stock for ${item.name}`}
                />
                <span className="text-xs text-stone-500">{item.unit}</span>
                <Button
                  variant="secondary"
                  className="ml-auto px-3 py-1.5"
                  disabled={busy === `inv-${item.id}`}
                  onClick={() => onSet(item)}
                >
                  Set
                </Button>
                <Button
                  className="px-3 py-1.5"
                  disabled={busy === `inv-par-${item.id}`}
                  onClick={() => onReceivePar(item)}
                >
                  Receive par
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-xs text-stone-400">
        Placing public orders decrements stock automatically via recipes. When
        stock falls to the reorder point, a restock task appears in the staff hub.
      </p>
    </>
  );
}
