/**
 * Seed for Agentic Restaurant OS.
 *
 * Produces a realistic restaurant on prisma/dev.db:
 *   - 5 categories, 24 menu items (with recipe links into inventory)
 *   - 20 inventory ingredients with par levels / reorder points / lead times
 *   - 12 tables across 4 zones
 *   - 6 staff with shifts (yesterday through tomorrow) and a task board
 *   - 30 reservations across the next 14 days
 *   - 200+ orders spread over the last 14 days with realistic lunch/dinner
 *     hour distribution, statuses, KOT tickets and payment data
 *   - 6 guest reviews (3 answered, 3 open)
 *   - 5 agent runs computed live from the seeded data (real AgentRun rows)
 *
 * Deterministic: a seeded PRNG makes repeated runs reproducible.
 * Run with: npm run db:seed
 */

import { PrismaClient } from "@prisma/client";
import { runAgent } from "../src/lib/agents";

const db = new PrismaClient();

/* ------------------------------------------------------------------ */
/* Deterministic RNG                                                   */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = mulberry32(20261209);
const rand = (min: number, max: number) => min + rnd() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const chance = (p: number) => rnd() < p;
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}
function weightedPick<T>(entries: [T, number][]): T {
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let roll = rnd() * total;
  for (const [value, w] of entries) {
    roll -= w;
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}
function weightedSample<T>(entries: [T, number][], k: number): T[] {
  const pool = [...entries];
  const out: T[] = [];
  while (out.length < k && pool.length > 0) {
    const total = pool.reduce((a, [, w]) => a + w, 0);
    let roll = rnd() * total;
    let idx = 0;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i][1];
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    out.push(pool[idx][0]);
    pool.splice(idx, 1);
  }
  return out;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const usedCodes = new Set<string>();
function makeCode(prefix: "ORD" | "RES"): string {
  for (let i = 0; i < 100; i++) {
    let suffix = "";
    for (let j = 0; j < 6; j++) {
      suffix += CODE_CHARS[Math.floor(rnd() * CODE_CHARS.length)];
    }
    const code = `${prefix}-${suffix}`;
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
  throw new Error("Code space exhausted");
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

type RecipeSpec = [string, number]; // [ingredient name, qty per serving]

interface ItemSpec {
  category: string;
  name: string;
  description: string;
  price: number;
  cost: number;
  popularity: number;
  recipe: RecipeSpec[];
}

const MENU: ItemSpec[] = [
  // Starters
  {
    category: "Starters",
    name: "Garlic Breadsticks",
    description: "Wood-oven breadsticks with garlic butter and sea salt.",
    price: 5.5, cost: 1.35, popularity: 3,
    recipe: [["Flour", 0.12], ["Olive Oil", 0.02]],
  },
  {
    category: "Starters",
    name: "Tomato Basil Soup",
    description: "Slow-simmered tomato soup finished with cream and basil.",
    price: 6.5, cost: 1.75, popularity: 2,
    recipe: [["Tomato Sauce", 0.25], ["Heavy Cream", 0.05], ["Basil", 0.01]],
  },
  {
    category: "Starters",
    name: "Crispy Calamari",
    description: "Lightly battered, flash-fried, with lemon and aioli.",
    price: 11, cost: 4.3, popularity: 2,
    recipe: [["Flour", 0.15], ["Olive Oil", 0.05], ["Lemons", 0.05]],
  },
  {
    category: "Starters",
    name: "House Salad",
    description: "Crisp greens, shaved parmesan, tomato, house vinaigrette.",
    price: 8, cost: 2.2, popularity: 2,
    recipe: [["Lettuce", 0.18], ["Tomato Sauce", 0.05], ["Olive Oil", 0.03], ["Parmesan", 0.02]],
  },
  // Mains
  {
    category: "Mains",
    name: "Grilled Salmon",
    description: "Atlantic fillet over charred lemon, olive oil and herbs.",
    price: 19, cost: 8.4, popularity: 3,
    recipe: [["Salmon Fillet", 0.22], ["Lemons", 0.08], ["Olive Oil", 0.03]],
  },
  {
    category: "Mains",
    name: "Chicken Parmigiana",
    description: "Breaded chicken, tomato sauce, melted mozzarella.",
    price: 16.5, cost: 5.6, popularity: 3,
    recipe: [["Chicken Breast", 0.24], ["Tomato Sauce", 0.15], ["Mozzarella", 0.08], ["Flour", 0.06]],
  },
  {
    category: "Mains",
    name: "Ribeye Steak",
    description: "14 oz ribeye, hard-seared, with rosemary olive oil.",
    price: 28, cost: 12.8, popularity: 1.2,
    recipe: [["Beef", 0.35], ["Olive Oil", 0.04]],
  },
  {
    category: "Mains",
    name: "Pasta Carbonara",
    description: "Fresh pasta, cream, parmesan, cracked pepper.",
    price: 14.5, cost: 4.6, popularity: 3,
    recipe: [["Pasta", 0.18], ["Heavy Cream", 0.12], ["Parmesan", 0.04]],
  },
  {
    category: "Mains",
    name: "Beef Burger",
    description: "Smashed patty, mozzarella, house pickles, brioche bun.",
    price: 13, cost: 4.45, popularity: 3,
    recipe: [["Beef", 0.2], ["Flour", 0.09], ["Lettuce", 0.04], ["Mozzarella", 0.03]],
  },
  {
    category: "Mains",
    name: "Vegetable Stir Fry",
    description: "Wok-tossed greens and noodles in ginger-soy glaze.",
    price: 12.5, cost: 3.85, popularity: 2,
    recipe: [["Pasta", 0.16], ["Lettuce", 0.12], ["Olive Oil", 0.04], ["Tomato Sauce", 0.08]],
  },
  // Pizza
  {
    category: "Pizza",
    name: "Margherita",
    description: "Tomato, fior di latte mozzarella, basil. The classic.",
    price: 12, cost: 3.15, popularity: 3.5,
    recipe: [["Flour", 0.25], ["Tomato Sauce", 0.14], ["Mozzarella", 0.12], ["Basil", 0.012]],
  },
  {
    category: "Pizza",
    name: "Pepperoni",
    description: "Cup-and-char pepperoni, mozzarella, hot honey drizzle.",
    price: 14, cost: 4.05, popularity: 3.2,
    recipe: [["Flour", 0.25], ["Tomato Sauce", 0.14], ["Mozzarella", 0.14]],
  },
  {
    category: "Pizza",
    name: "Quattro Formaggi",
    description: "Four cheeses, cream base, cracked pepper.",
    price: 15, cost: 5.1, popularity: 2.4,
    recipe: [["Flour", 0.25], ["Mozzarella", 0.16], ["Parmesan", 0.05], ["Heavy Cream", 0.04]],
  },
  {
    category: "Pizza",
    name: "Veggie Garden",
    description: "Roasted vegetables, mozzarella, basil, tomato base.",
    price: 13, cost: 3.75, popularity: 2.2,
    recipe: [["Flour", 0.25], ["Tomato Sauce", 0.12], ["Mozzarella", 0.1], ["Lettuce", 0.05], ["Basil", 0.008]],
  },
  // Desserts
  {
    category: "Desserts",
    name: "Tiramisu",
    description: "Espresso-soaked layers, mascarpone cream, cocoa.",
    price: 7.5, cost: 2.15, popularity: 2.4,
    recipe: [["Heavy Cream", 0.1], ["Chocolate", 0.03], ["Coffee Beans", 0.04]],
  },
  {
    category: "Desserts",
    name: "Chocolate Lava Cake",
    description: "Warm dark-chocolate cake with a molten center.",
    price: 8, cost: 2.55, popularity: 2.8,
    recipe: [["Chocolate", 0.09], ["Flour", 0.05], ["Milk", 0.05]],
  },
  {
    category: "Desserts",
    name: "New York Cheesecake",
    description: "Dense baked cheesecake, seasonal compote.",
    price: 7, cost: 2.1, popularity: 2.2,
    recipe: [["Milk", 0.08], ["Heavy Cream", 0.06], ["Flour", 0.04]],
  },
  {
    category: "Desserts",
    name: "Vanilla Gelato",
    description: "Small-batch vanilla bean gelato.",
    price: 5.5, cost: 1.45, popularity: 2,
    recipe: [["Gelato Base", 0.12], ["Milk", 0.04]],
  },
  // Drinks
  {
    category: "Drinks",
    name: "Espresso",
    description: "Double shot from the house blend.",
    price: 3.5, cost: 0.55, popularity: 3.4,
    recipe: [["Coffee Beans", 0.02]],
  },
  {
    category: "Drinks",
    name: "Cappuccino",
    description: "Double shot with velvety steamed milk.",
    price: 4.5, cost: 0.85, popularity: 3.2,
    recipe: [["Coffee Beans", 0.02], ["Milk", 0.12]],
  },
  {
    category: "Drinks",
    name: "Fresh Lemonade",
    description: "Pressed lemons, light cane sugar, mint.",
    price: 4, cost: 0.75, popularity: 3,
    recipe: [["Lemons", 0.15]],
  },
  {
    category: "Drinks",
    name: "House Red Wine",
    description: "Glass of the cellar pour, medium-bodied red.",
    price: 9, cost: 3.3, popularity: 2.4,
    recipe: [["Red Wine", 0.2]],
  },
  {
    category: "Drinks",
    name: "Craft Beer",
    description: "Rotating local pale ale, 12 oz pour.",
    price: 6.5, cost: 2.1, popularity: 2.6,
    recipe: [["Craft Beer", 1]],
  },
  {
    category: "Drinks",
    name: "Sparkling Water",
    description: "Sparkling mineral water over ice, lemon twist.",
    price: 3, cost: 0.45, popularity: 2.2,
    recipe: [],
  },
];

const CATEGORIES = ["Starters", "Mains", "Pizza", "Desserts", "Drinks"];

/* ------------------------------------------------------------------ */
/* Inventory                                                           */
/* ------------------------------------------------------------------ */

interface InvSpec {
  name: string;
  unit: string;
  parLevel: number;
  reorderPoint: number;
  leadTimeDays: number;
  costPerUnit: number;
  stockQty: number;
}

const INVENTORY: InvSpec[] = [
  { name: "Flour", unit: "kg", parLevel: 40, reorderPoint: 15, leadTimeDays: 3, costPerUnit: 0.8, stockQty: 26 },
  { name: "Tomato Sauce", unit: "L", parLevel: 24, reorderPoint: 8, leadTimeDays: 2, costPerUnit: 2.4, stockQty: 11 },
  { name: "Mozzarella", unit: "kg", parLevel: 18, reorderPoint: 8, leadTimeDays: 2, costPerUnit: 7.5, stockQty: 6.5 },
  { name: "Parmesan", unit: "kg", parLevel: 6, reorderPoint: 2, leadTimeDays: 4, costPerUnit: 14, stockQty: 3.8 },
  { name: "Basil", unit: "kg", parLevel: 2.5, reorderPoint: 0.8, leadTimeDays: 1, costPerUnit: 18, stockQty: 1.4 },
  { name: "Olive Oil", unit: "L", parLevel: 10, reorderPoint: 3, leadTimeDays: 3, costPerUnit: 9, stockQty: 6.2 },
  { name: "Chicken Breast", unit: "kg", parLevel: 22, reorderPoint: 8, leadTimeDays: 2, costPerUnit: 8.5, stockQty: 14 },
  { name: "Beef", unit: "kg", parLevel: 26, reorderPoint: 10, leadTimeDays: 3, costPerUnit: 13, stockQty: 17.5 },
  { name: "Salmon Fillet", unit: "kg", parLevel: 14, reorderPoint: 6, leadTimeDays: 2, costPerUnit: 19, stockQty: 4.2 },
  { name: "Pasta", unit: "kg", parLevel: 16, reorderPoint: 6, leadTimeDays: 3, costPerUnit: 2.2, stockQty: 9.5 },
  { name: "Heavy Cream", unit: "L", parLevel: 9, reorderPoint: 3, leadTimeDays: 2, costPerUnit: 5.5, stockQty: 4.8 },
  { name: "Potatoes", unit: "kg", parLevel: 20, reorderPoint: 8, leadTimeDays: 4, costPerUnit: 1.6, stockQty: 12 },
  { name: "Lettuce", unit: "kg", parLevel: 8, reorderPoint: 3, leadTimeDays: 1, costPerUnit: 3.2, stockQty: 2.2 },
  { name: "Chocolate", unit: "kg", parLevel: 7, reorderPoint: 2.5, leadTimeDays: 3, costPerUnit: 11, stockQty: 1.8 },
  { name: "Coffee Beans", unit: "kg", parLevel: 8, reorderPoint: 3, leadTimeDays: 5, costPerUnit: 15, stockQty: 5.5 },
  { name: "Milk", unit: "L", parLevel: 20, reorderPoint: 7, leadTimeDays: 2, costPerUnit: 1.2, stockQty: 13 },
  { name: "Lemons", unit: "kg", parLevel: 6, reorderPoint: 2, leadTimeDays: 2, costPerUnit: 3.8, stockQty: 3.4 },
  { name: "Red Wine", unit: "bottle", parLevel: 24, reorderPoint: 8, leadTimeDays: 5, costPerUnit: 9.5, stockQty: 16 },
  { name: "Craft Beer", unit: "bottle", parLevel: 48, reorderPoint: 18, leadTimeDays: 3, costPerUnit: 2.6, stockQty: 30 },
  { name: "Gelato Base", unit: "L", parLevel: 8, reorderPoint: 3, leadTimeDays: 2, costPerUnit: 6.5, stockQty: 4.5 },
];

/* ------------------------------------------------------------------ */
/* Tables, staff, guests                                               */
/* ------------------------------------------------------------------ */

const TABLES: { name: string; seats: number; zone: string }[] = [
  { name: "T1", seats: 2, zone: "Main" },
  { name: "T2", seats: 2, zone: "Main" },
  { name: "T3", seats: 4, zone: "Main" },
  { name: "T4", seats: 4, zone: "Main" },
  { name: "T5", seats: 4, zone: "Main" },
  { name: "T6", seats: 6, zone: "Main" },
  { name: "P1", seats: 4, zone: "Patio" },
  { name: "P2", seats: 6, zone: "Patio" },
  { name: "P3", seats: 6, zone: "Patio" },
  { name: "B1", seats: 2, zone: "Bar" },
  { name: "B2", seats: 2, zone: "Bar" },
  { name: "PR1", seats: 8, zone: "Private" },
];

const STAFF: { name: string; role: string; phone: string }[] = [
  { name: "Maya Chen", role: "owner", phone: "+1 555 0101" },
  { name: "Derek Alvarez", role: "manager", phone: "+1 555 0102" },
  { name: "Antoine Boucher", role: "chef", phone: "+1 555 0103" },
  { name: "Sofia Reyes", role: "cook", phone: "+1 555 0104" },
  { name: "James Park", role: "server", phone: "+1 555 0105" },
  { name: "Leo Morgan", role: "host", phone: "+1 555 0106" },
];

const GUEST_NAMES = [
  "Olivia Bennett", "Ethan Ross", "Nina Kovacs", "Marcus Webb",
  "Aria Shah", "Liam Doyle", "Zoe Carter", "Noah Kim",
  "Ruby Alvarez", "Owen Foster", "Mila Novak", "Caleb Wright",
  "Ivy Lindqvist", "Theo Marchetti", "Lena Fischer", "Jonah Blake",
  "Wren Sato", "Felix Moreau", "Dana Idris", "Cole Harmon",
];

/* ------------------------------------------------------------------ */
/* Reviews                                                             */
/* ------------------------------------------------------------------ */

const REVIEWS: { name: string; rating: number; comment: string; responded: boolean; daysAgo: number }[] = [
  {
    name: "Priya N.", rating: 5,
    comment: "The margherita was perfect and our server was lovely. The patio at sunset is the best seat in the house.",
    responded: true, daysAgo: 9,
  },
  {
    name: "Tom W.", rating: 2,
    comment: "Waited 40 minutes for cold food. Very disappointed for the price point.",
    responded: false, daysAgo: 8,
  },
  {
    name: "Aisha K.", rating: 4,
    comment: "Great flavors, friendly staff. The room got a bit loud at peak.",
    responded: false, daysAgo: 6,
  },
  {
    name: "Marcus D.", rating: 5,
    comment: "Ribeye cooked exactly right, espresso to finish. This place gets it.",
    responded: true, daysAgo: 4,
  },
  {
    name: "Elena R.", rating: 3,
    comment: "Nice enough, but we waited a long time between courses.",
    responded: false, daysAgo: 2,
  },
  {
    name: "Jonah P.", rating: 4,
    comment: "Attentive service and a lovely cheesecake. Will be back with friends.",
    responded: true, daysAgo: 1,
  },
];

/* ------------------------------------------------------------------ */
/* Seed pipeline                                                       */
/* ------------------------------------------------------------------ */

async function main() {
  console.log("Seeding Agentic Restaurant OS...");

  // 1. Clean slate (FK-safe order).
  await db.task.deleteMany();
  await db.shift.deleteMany();
  await db.agentRun.deleteMany();
  await db.review.deleteMany();
  await db.kot.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.reservation.deleteMany();
  await db.recipeItem.deleteMany();
  await db.menuItem.deleteMany();
  await db.category.deleteMany();
  await db.inventoryItem.deleteMany();
  await db.restaurantTable.deleteMany();
  await db.staff.deleteMany();

  // 2. Inventory + categories + menu + recipes.
  const inventoryRows = await Promise.all(
    INVENTORY.map((spec) =>
      db.inventoryItem.create({
        data: {
          name: spec.name,
          unit: spec.unit,
          stockQty: spec.stockQty,
          parLevel: spec.parLevel,
          reorderPoint: spec.reorderPoint,
          leadTimeDays: spec.leadTimeDays,
          costPerUnit: spec.costPerUnit,
        },
      }),
    ),
  );
  const invByName = new Map(inventoryRows.map((i) => [i.name, i]));

  const categoryRows = await Promise.all(
    CATEGORIES.map((name, i) =>
      db.category.create({ data: { name, sortOrder: i } }),
    ),
  );
  const catByName = new Map(categoryRows.map((c) => [c.name, c]));

  const menuRows: { spec: ItemSpec; id: string }[] = [];
  for (const spec of MENU) {
    const created = await db.menuItem.create({
      data: {
        categoryId: catByName.get(spec.category)!.id,
        name: spec.name,
        description: spec.description,
        price: spec.price,
        cost: spec.cost,
        isAvailable: true,
      },
    });
    menuRows.push({ spec, id: created.id });

    for (const [ingName, qty] of spec.recipe) {
      const inv = invByName.get(ingName);
      if (!inv) throw new Error(`Recipe references unknown ingredient: ${ingName}`);
      await db.recipeItem.create({
        data: {
          menuItemId: created.id,
          inventoryItemId: inv.id,
          qtyPerServing: qty,
        },
      });
    }
  }
  console.log(`  menu: ${menuRows.length} items, ${INVENTORY.length} ingredients`);

  // 3. Tables.
  const tableRows = await Promise.all(
    TABLES.map((t) =>
      db.restaurantTable.create({
        data: { name: t.name, seats: t.seats, zone: t.zone, status: "available" },
      }),
    ),
  );
  const tableByName = new Map(tableRows.map((t) => [t.name, t]));

  // 4. Staff + shifts + tasks.
  const staffRows = await Promise.all(
    STAFF.map((s) =>
      db.staff.create({ data: { name: s.name, role: s.role, phone: s.phone } }),
    ),
  );
  const staffByRole = new Map(staffRows.map((s) => [s.role, s]));
  const staffByName = new Map(staffRows.map((s) => [s.name, s]));

  const today = startOfToday();
  const dayAt = (daysFromToday: number, hour: number, minute = 0) => {
    const d = new Date(today.getTime() + daysFromToday * DAY);
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  const shiftSpecs: {
    role: string; days: number; startH: number; endH: number; zone: string; status: string;
  }[] = [
    { role: "chef", days: -1, startH: 15, endH: 22, zone: "Kitchen", status: "completed" },
    { role: "cook", days: -1, startH: 15, endH: 22, zone: "Kitchen", status: "completed" },
    { role: "server", days: -1, startH: 16, endH: 22, zone: "Floor", status: "completed" },
    { role: "host", days: -1, startH: 16, endH: 21, zone: "Door", status: "completed" },
    { role: "manager", days: 0, startH: 10, endH: 18, zone: "Floor", status: "scheduled" },
    { role: "chef", days: 0, startH: 15, endH: 23, zone: "Kitchen", status: "scheduled" },
    { role: "cook", days: 0, startH: 15, endH: 23, zone: "Kitchen", status: "scheduled" },
    { role: "server", days: 0, startH: 16, endH: 22, zone: "Floor", status: "scheduled" },
    { role: "host", days: 0, startH: 16, endH: 21, zone: "Door", status: "scheduled" },
    { role: "manager", days: 1, startH: 10, endH: 18, zone: "Floor", status: "scheduled" },
    { role: "chef", days: 1, startH: 15, endH: 23, zone: "Kitchen", status: "scheduled" },
    { role: "cook", days: 1, startH: 15, endH: 23, zone: "Kitchen", status: "scheduled" },
    { role: "server", days: 1, startH: 16, endH: 22, zone: "Floor", status: "scheduled" },
    { role: "host", days: 1, startH: 16, endH: 21, zone: "Door", status: "scheduled" },
  ];

  await Promise.all(
    shiftSpecs.map((s) =>
      db.shift.create({
        data: {
          staffId: staffByRole.get(s.role)!.id,
          start: dayAt(s.days, s.startH),
          end: dayAt(s.days, s.endH),
          zone: s.zone,
          status: s.status,
        },
      }),
    ),
  );

  const taskSpecs: {
    title: string; description: string; priority: string; status: string;
    assignee?: string; source: string; inventoryItem?: string;
  }[] = [
    {
      title: "Prep dessert station for dinner service",
      description: "Batch tiramisu cream, portion lava cake batter, check gelato stock.",
      priority: "normal", status: "open", assignee: "Antoine Boucher", source: "manual",
    },
    {
      title: "Deep clean the espresso machine",
      description: "Backflush group heads and descale the steam wand before the dinner rush.",
      priority: "normal", status: "in_progress", assignee: "Sofia Reyes", source: "manual",
    },
    {
      title: "Verify the reservation list and call large parties",
      description: "Confirm tomorrow's party of 8 in the private room and reconfirm any booking over 6.",
      priority: "normal", status: "open", assignee: "Leo Morgan", source: "manual",
    },
    {
      title: "Restock Mozzarella",
      description: "System task: stock (6.5 kg) is at or below the reorder point (8 kg). Par level is 18 kg.",
      priority: "high", status: "open", assignee: "Sofia Reyes", source: "system", inventoryItem: "Mozzarella",
    },
    {
      title: "Restock Chocolate",
      description: "System task: stock (1.8 kg) is at or below the reorder point (2.5 kg). Par level is 7 kg.",
      priority: "high", status: "open", source: "system", inventoryItem: "Chocolate",
    },
    {
      title: "Refresh menu photos for the website",
      description: "Shoot the spring cocktail and dessert features for the gallery.",
      priority: "low", status: "done", assignee: "Derek Alvarez", source: "manual",
    },
  ];

  await Promise.all(
    taskSpecs.map((t) =>
      db.task.create({
        data: {
          title: t.title,
          description: t.description,
          priority: t.priority,
          status: t.status,
          assigneeId: t.assignee ? staffByName.get(t.assignee)!.id : null,
          source: t.source,
          completedAt: t.status === "done" ? new Date(Date.now() - 3 * DAY) : null,
          inventoryItemId: t.inventoryItem ? invByName.get(t.inventoryItem)!.id : null,
        },
      }),
    ),
  );
  console.log(`  staff: ${staffRows.length}, shifts: ${shiftSpecs.length}, tasks: ${taskSpecs.length}`);

  // 5. Reservations — 30 across the next 14 days with table auto-fit.
  const slotTimes = ["12:00", "12:30", "13:00", "18:00", "18:30", "19:00", "19:30", "20:00"];
  const reservationBook: Map<string, Set<string>> = new Map(); // tableName -> occupied slot keys

  function slotKey(days: number, hhmm: string): string[] {
    // ±90-minute overlap window represented as the slot itself plus neighbors
    const idx = slotTimes.indexOf(hhmm);
    const keys = [`${days}:${hhmm}`];
    if (idx > 0) keys.push(`${days}:${slotTimes[idx - 1]}`);
    if (idx < slotTimes.length - 1) keys.push(`${days}:${slotTimes[idx + 1]}`);
    return keys;
  }

  let reservationsCreated = 0;
  const RESERVATION_TARGET = 30;
  for (let days = 0; days < 14 && reservationsCreated < RESERVATION_TARGET; days++) {
    const perDay = days < 2 ? 3 : 2;
    for (let k = 0; k < perDay && reservationsCreated < RESERVATION_TARGET; k++) {
      const partySize = weightedPick([
        [2, 9], [4, 7], [3, 4], [6, 3], [5, 2], [8, 2],
      ]);
      const hhmm = pick(slotTimes);
      const name = GUEST_NAMES[(days * 2 + k) % GUEST_NAMES.length];
      const phone = `+1 555 ${String(200 + reservationsCreated).padStart(4, "0")}`;

      // Find tightest table that fits and doesn't overlap this slot.
      const candidates = TABLES.filter((t) => t.seats >= partySize).sort(
        (a, b) => a.seats - b.seats,
      );
      let chosen: (typeof TABLES)[number] | null = null;
      for (const t of candidates) {
        const busy = slotKey(days, hhmm).some((key) =>
          reservationBook.get(t.name)?.has(key),
        );
        if (!busy) {
          chosen = t;
          break;
        }
      }
      if (chosen) {
        for (const key of slotKey(days, hhmm)) {
          if (!reservationBook.has(chosen.name)) reservationBook.set(chosen.name, new Set());
          reservationBook.get(chosen.name)!.add(key);
        }
      }

      const hour = Number(hhmm.split(":")[0]);
      const minute = Number(hhmm.split(":")[1]);
      const notes = chance(0.25)
        ? pick([
            "Birthday — bringing a cake.",
            "Window seat if possible.",
            "Nut allergy at the table.",
            "Celebrating an anniversary.",
          ])
        : null;

      await db.reservation.create({
        data: {
          code: makeCode("RES"),
          name,
          phone,
          partySize,
          dateTime: dayAt(days, hour, minute),
          status: "confirmed",
          tableId: chosen ? tableByName.get(chosen.name)!.id : null,
          notes,
        },
      });
      reservationsCreated++;
    }
  }
  console.log(`  reservations: ${reservationsCreated}`);

  // 6. Orders — 200+ over the last 14 days with realistic hour distribution.
  const hourWeights: [number, number][] = [
    [11, 0.5], [12, 1.6], [13, 1.4], [14, 0.7], [15, 0.3], [16, 0.25],
    [17, 0.6], [18, 1.5], [19, 1.8], [20, 1.5], [21, 0.9], [22, 0.35],
  ];
  const weekdayFactor = [1.05, 0.7, 0.75, 0.85, 0.9, 1.2, 1.3]; // Sun..Sat
  const menuEntries: [ItemSpec, number][] = menuRows.map((m) => [m.spec, m.spec.popularity]);

  const now = new Date();
  let kotCounter = 1001;
  let ordersCreated = 0;
  const activeDineInTables = new Set<string>();
  const cleaningTables = new Set<string>();

  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const day = new Date(today.getTime() - daysAgo * DAY);
    const weekday = day.getDay();
    const target = Math.max(8, Math.round(17.5 * weekdayFactor[weekday] + rand(-3, 3)));
    const isToday = daysAgo === 0;
    const currentHour = isToday ? now.getHours() : 23;
    const currentMinute = isToday ? now.getMinutes() : 59;

    for (let i = 0; i < target; i++) {
      const hour = weightedPick(hourWeights);
      if (hour > currentHour) continue; // don't fabricate future timestamps
      const minute = randInt(0, 59);
      const createdAt = new Date(day);
      createdAt.setHours(hour, minute, randInt(0, 59), 0);
      if (isToday && createdAt.getTime() > now.getTime()) continue;

      const ageMinutes = (now.getTime() - createdAt.getTime()) / MIN;
      const type = chance(0.62) ? "dine_in" : "takeout";

      // Status by age (today) or completed (history).
      let status: string;
      if (!isToday) {
        status = chance(0.03) ? "cancelled" : "completed";
      } else if (ageMinutes < 30) {
        status = chance(0.6) ? "placed" : "preparing";
      } else if (ageMinutes < 75) {
        status = weightedPick([
          ["preparing", 4.5], ["ready", 3.5], ["served", 2],
        ]);
      } else if (ageMinutes < 120) {
        status = weightedPick([
          ["ready", 4], ["served", 4], ["completed", 2],
        ]);
      } else {
        status = chance(0.94) ? "completed" : "cancelled";
      }

      // Table assignment for dine-in.
      let table: (typeof TABLES)[number] | null = null;
      if (type === "dine_in") {
        const isActive = ["placed", "preparing", "ready"].includes(status);
        const justServed = status === "served" && ageMinutes <= 45 && isToday;
        if (isActive || justServed) {
          const free = TABLES.filter(
            (t) =>
              !activeDineInTables.has(t.name) && !cleaningTables.has(t.name),
          );
          if (free.length > 0) {
            table = pick(free);
            if (isActive) activeDineInTables.add(table.name);
            else cleaningTables.add(table.name);
          }
          // If nothing is free the order quietly becomes takeout (table stays null).
        } else {
          // Historical dine-in: assign a random table for realism (no live status impact).
          table = pick(TABLES);
        }
      }

      // Cart: 1-3 distinct items, qty mostly 1.
      const nLines = weightedPick([[1, 4.5], [2, 3.5], [3, 2]]);
      const chosenSpecs = weightedSample(menuEntries, nLines);
      const lines = chosenSpecs.map((spec) => {
        const qty = chance(0.72) ? 1 : 2;
        const menuItem = menuRows.find((m) => m.spec === spec)!;
        return {
          menuItemId: menuItem.id,
          name: spec.name,
          qty,
          unitPrice: spec.price,
          lineTotal: r2(spec.price * qty),
          notes: chance(0.12) ? pick(["no onions", "extra spicy", "on the side", "well done"]) : null,
        };
      });

      const subtotal = r2(lines.reduce((a, l) => a + l.lineTotal, 0));
      const tax = r2(subtotal * 0.08);
      const total = r2(subtotal + tax);

      const kotStatus =
        status === "cancelled" ? "placed" : status === "completed" ? "served" : status;
      const kotReadyAt =
        kotStatus === "ready" || kotStatus === "served"
          ? new Date(createdAt.getTime() + randInt(8, 15) * MIN)
          : null;
      const kotServedAt =
        kotStatus === "served" ? new Date(createdAt.getTime() + randInt(18, 40) * MIN) : null;
      const servedAt = ["served", "completed"].includes(status)
        ? kotServedAt
        : null;

      const paymentStatus = status === "cancelled" ? "unpaid" : ["served", "completed"].includes(status) ? "paid" : "unpaid";
      const paymentMethod =
        paymentStatus === "paid" ? weightedPick([["card", 6], ["cash", 2.5], ["online", 1.5]]) : null;

      const customerName =
        type === "takeout" && chance(0.6)
          ? pick(GUEST_NAMES)
          : chance(0.35)
            ? pick(GUEST_NAMES)
            : null;

      await db.order.create({
        data: {
          code: makeCode("ORD"),
          type: table ? "dine_in" : type,
          status,
          tableId: table ? tableByName.get(table.name)!.id : null,
          customerName,
          subtotal,
          taxRate: 0.08,
          tax,
          total,
          paymentStatus,
          paymentMethod,
          createdAt,
          servedAt,
          items: { create: lines },
          kots: {
            create: {
              ticketNo: `KT-${kotCounter++}`,
              status: kotStatus,
              createdAt,
              readyAt: kotReadyAt,
              servedAt: kotServedAt,
            },
          },
        },
      });
      ordersCreated++;
    }
  }

  // Sync table statuses with active orders.
  for (const t of tableRows) {
    const status = activeDineInTables.has(t.name)
      ? "occupied"
      : cleaningTables.has(t.name)
        ? "cleaning"
        : "available";
    if (status !== "available") {
      await db.restaurantTable.update({ where: { id: t.id }, data: { status } });
    }
  }
  console.log(`  orders: ${ordersCreated} (KOTs: ${kotCounter - 1001})`);

  // 7. Reviews.
  for (const r of REVIEWS) {
    await db.review.create({
      data: {
        customerName: r.name,
        rating: r.rating,
        comment: r.comment,
        createdAt: new Date(Date.now() - r.daysAgo * DAY - randInt(0, 6) * 3600 * 1000),
        response: r.responded
          ? pick([
              "Thank you for the kind words — we have shared them with the team. See you soon!",
              "We really appreciate this. The whole crew is grateful for the shout-out.",
              "Reviews like this are why we do it. Looking forward to your next visit.",
            ])
          : null,
      },
    });
  }
  console.log(`  reviews: ${REVIEWS.length}`);

  // 8. Agent runs — computed live from the freshly seeded data.
  const agentIds = [
    "demand-forecast",
    "pricing-suggest",
    "inventory-reorder",
    "review-response",
    "table-optimizer",
  ];
  for (let i = 0; i < agentIds.length; i++) {
    const result = await runAgent(agentIds[i]);
    await db.agentRun.create({
      data: {
        agent: agentIds[i],
        input: JSON.stringify({ agent: agentIds[i], seeded: true }),
        output: JSON.stringify(result),
        createdAt: new Date(Date.now() - (agentIds.length - i) * 7 * MIN),
      },
    });
    console.log(`  agent run: ${agentIds[i]} — ${result.summary}`);
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
