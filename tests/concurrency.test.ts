/**
 * Concurrency contract tests — agentic-restaurant-os issue #2.
 *
 * Run with (zero new dependencies — node:test via the tsx loader):
 *   npx tsx --test tests/concurrency.test.ts
 *
 * Contracts pinned here (failing-first on pre-fix code):
 *   1. Two concurrent reservation creates must never double-book the same
 *      table for an overlapping slot (transaction + serializable check).
 *   2. KOT status transitions are compare-and-swap: exactly one concurrent
 *      writer wins, the stale write is rejected with 409 (never applied).
 *   3. Order status transitions are compare-and-swap through a legal
 *      state machine; stale writes are rejected with 409.
 *
 * Fixtures are created and removed by id — the test never touches rows it
 * did not create.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { db } from "../src/lib/db";
import { createReservation } from "../src/lib/reservations";
import { PATCH as patchKot } from "../src/app/api/kot/[id]/route";
import { PATCH as patchOrder } from "../src/app/api/orders/[id]/route";

const runId = randomUUID().slice(0, 8);

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function routeParams(id: string): { params: { id: string } } {
  return { params: { id } };
}

async function settleStatuses(
  promises: Promise<Response>[],
): Promise<number[]> {
  const settled = await Promise.allSettled(promises);
  return settled.map((s) => {
    if (s.status === "rejected") {
      throw new Error(`route handler threw: ${String(s.reason)}`);
    }
    return s.value.status;
  });
}

test("reservation: two concurrent creates never double-book the same table", async () => {
  // The probe table is the only candidate for partySize 12 (fresh test db,
  // no seed rows), so both racing creates resolve the SAME table — exactly
  // the double-booking window the issue targets.
  const table = await db.restaurantTable.create({
    data: { name: `ctest-${runId}`, seats: 12, zone: "test" },
  });
  const slot = new Date(Date.now() + 60 * 60000).toISOString();
  const input = {
    name: "Concurrency Probe",
    partySize: 12,
    dateTime: slot,
  };

  const [a, b] = await Promise.allSettled([
    createReservation({ ...input, phone: `+1555010${runId.slice(0, 4)}` }),
    createReservation({ ...input, phone: `+1555020${runId.slice(0, 4)}` }),
  ]);
  for (const s of [a, b]) {
    if (s.status === "rejected") {
      await db.restaurantTable.delete({ where: { id: table.id } });
      throw new Error(`createReservation threw: ${String(s.reason)}`);
    }
  }

  const onProbe = await db.reservation.findMany({
    where: { tableId: table.id },
  });
  const createdIds = (
    await db.reservation.findMany({ where: { phone: { startsWith: "+15550" } } })
  ).map((r) => r.id);

  try {
    assert.equal(
      onProbe.length,
      1,
      `double-booked: ${onProbe.length} confirmed reservations landed on table ${table.name} for the same overlapping slot`,
    );
  } finally {
    await db.reservation.deleteMany({ where: { id: { in: createdIds } } });
    await db.restaurantTable.delete({ where: { id: table.id } });
  }
});

test("kot: one concurrent transition wins, the stale write is rejected 409", async () => {
  const order = await db.order.create({
    data: { code: `ORD-C${runId}A`, type: "dine_in", status: "placed" },
  });
  const kot = await db.kot.create({
    data: { orderId: order.id, ticketNo: `K-C${runId}A` },
  });

  try {
    const statuses = await settleStatuses([
      patchKot(
        jsonRequest(`http://test/api/kot/${kot.id}`, { status: "preparing" }),
        routeParams(kot.id),
      ),
      patchKot(
        jsonRequest(`http://test/api/kot/${kot.id}`, { status: "preparing" }),
        routeParams(kot.id),
      ),
    ]);

    assert.deepEqual(
      statuses.sort(),
      [200, 409],
      `expected exactly one winner and one 409, got ${statuses}`,
    );
    const after = await db.kot.findUnique({ where: { id: kot.id } });
    assert.equal(after?.status, "preparing");

    // Replaying the same transition against the new state is stale → 409.
    const replay = await patchKot(
      jsonRequest(`http://test/api/kot/${kot.id}`, { status: "preparing" }),
      routeParams(kot.id),
    );
    assert.equal(replay.status, 409);

    // Validation is preserved: a two-step jump is still rejected as 422.
    const kot2 = await db.kot.create({
      data: { orderId: order.id, ticketNo: `K-C${runId}B`, status: "placed" },
    });
    try {
      const jump = await patchKot(
        jsonRequest(`http://test/api/kot/${kot2.id}`, { status: "ready" }),
        routeParams(kot2.id),
      );
      assert.equal(jump.status, 422);
      const untouched = await db.kot.findUnique({ where: { id: kot2.id } });
      assert.equal(untouched?.status, "placed");
    } finally {
      await db.kot.delete({ where: { id: kot2.id } });
    }
  } finally {
    await db.kot.delete({ where: { id: kot.id } });
    await db.order.delete({ where: { id: order.id } });
  }
});

test("kot: full served flow frees a dine-in table exactly once", async () => {
  const table = await db.restaurantTable.create({
    data: { name: `ctest-flow-${runId}`, seats: 2, zone: "test" },
  });
  const order = await db.order.create({
    data: {
      code: `ORD-F${runId}`,
      type: "dine_in",
      status: "preparing",
      tableId: table.id,
    },
  });
  const kot = await db.kot.create({
    data: { orderId: order.id, ticketNo: `K-F${runId}`, status: "ready" },
  });

  try {
    const served = await patchKot(
      jsonRequest(`http://test/api/kot/${kot.id}`, { status: "served" }),
      routeParams(kot.id),
    );
    assert.equal(served.status, 200);

    // A second writer that raced the same transition is stale → 409, and the
    // side effects (order served, table cleaning) must not double-fire.
    const stale = await patchKot(
      jsonRequest(`http://test/api/kot/${kot.id}`, { status: "served" }),
      routeParams(kot.id),
    );
    assert.equal(stale.status, 409);

    const orderAfter = await db.order.findUnique({ where: { id: order.id } });
    assert.equal(orderAfter?.status, "served");
    assert.ok(orderAfter?.servedAt, "servedAt must be stamped exactly once");
    const tableAfter = await db.restaurantTable.findUnique({
      where: { id: table.id },
    });
    assert.equal(tableAfter?.status, "cleaning");
  } finally {
    await db.kot.delete({ where: { id: kot.id } });
    await db.order.delete({ where: { id: order.id } });
    await db.restaurantTable.delete({ where: { id: table.id } });
  }
});

test("order: concurrent status transitions CAS — one winner, stale write 409", async () => {
  const order = await db.order.create({
    data: { code: `ORD-C${runId}C`, type: "takeout", status: "placed" },
  });

  try {
    const statuses = await settleStatuses([
      patchOrder(
        jsonRequest(`http://test/api/orders/${order.id}`, { status: "preparing" }),
        routeParams(order.id),
      ),
      patchOrder(
        jsonRequest(`http://test/api/orders/${order.id}`, { status: "preparing" }),
        routeParams(order.id),
      ),
    ]);

    assert.deepEqual(
      statuses.sort(),
      [200, 409],
      `expected exactly one winner and one 409, got ${statuses}`,
    );
    const after = await db.order.findUnique({ where: { id: order.id } });
    assert.equal(after?.status, "preparing");

    const replay = await patchOrder(
      jsonRequest(`http://test/api/orders/${order.id}`, { status: "preparing" }),
      routeParams(order.id),
    );
    assert.equal(replay.status, 409);
  } finally {
    await db.order.delete({ where: { id: order.id } });
  }
});

test("order: cancelled-vs-preparing race stays legal and deterministic", async () => {
  const order = await db.order.create({
    data: { code: `ORD-C${runId}D`, type: "takeout", status: "placed" },
  });

  try {
    const statuses = await settleStatuses([
      patchOrder(
        jsonRequest(`http://test/api/orders/${order.id}`, { status: "cancelled" }),
        routeParams(order.id),
      ),
      patchOrder(
        jsonRequest(`http://test/api/orders/${order.id}`, { status: "preparing" }),
        routeParams(order.id),
      ),
    ]);

    // Contract: no 5xx, at least one writer wins, and the final state is
    // always the cancel. If "preparing" lands first, "cancelled" is still
    // legal from preparing, so the race resolves to the same terminal state
    // either way — placed -> preparing -> cancelled or placed -> cancelled.
    assert.equal(statuses.filter((s) => s >= 500).length, 0);
    assert.ok(statuses.includes(200), `at least one writer wins, got ${statuses}`);
    const after = await db.order.findUnique({ where: { id: order.id } });
    assert.equal(
      after?.status,
      "cancelled",
      `the race must always terminate in cancelled, got ${after?.status}`,
    );
  } finally {
    await db.order.delete({ where: { id: order.id } });
  }
});

test("order: illegal transition and payment-only update keep their contracts", async () => {
  const order = await db.order.create({
    data: { code: `ORD-C${runId}E`, type: "takeout", status: "placed" },
  });

  try {
    // completed requires served (or ready for takeout) — from placed it is
    // rejected atomically, never applied.
    const illegal = await patchOrder(
      jsonRequest(`http://test/api/orders/${order.id}`, { status: "completed" }),
      routeParams(order.id),
    );
    assert.equal(illegal.status, 409);
    const afterIllegal = await db.order.findUnique({ where: { id: order.id } });
    assert.equal(afterIllegal?.status, "placed");

    // Payment-only updates carry no status transition and still succeed.
    const pay = await patchOrder(
      jsonRequest(`http://test/api/orders/${order.id}`, {
        paymentStatus: "paid",
        paymentMethod: "cash",
      }),
      routeParams(order.id),
    );
    assert.equal(pay.status, 200);
    const afterPay = await db.order.findUnique({ where: { id: order.id } });
    assert.equal(afterPay?.paymentStatus, "paid");
    assert.equal(afterPay?.status, "placed");
  } finally {
    await db.order.delete({ where: { id: order.id } });
  }
});
