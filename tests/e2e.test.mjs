import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const PORT = 3456;
const BASE_URL = `http://127.0.0.1:${PORT}`;

class CookieClient {
  constructor() {
    this.cookie = "";
  }

  async request(urlPath, options = {}) {
    const headers = new Headers(options.headers || {});
    if (this.cookie) {
      headers.set("Cookie", this.cookie);
    }
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      ...options,
      headers,
      redirect: "manual",
    });

    const setCookie = res.headers.getSetCookie?.() || [];
    for (const c of setCookie) {
      const [kv] = c.split(";");
      if (kv.startsWith("familyspend_session=")) {
        const val = kv.split("=")[1];
        this.cookie = val ? kv : "";
      }
    }

    const contentType = res.headers.get("content-type") || "";
    const body = contentType.includes("application/json")
      ? await res.json()
      : await res.text();
    return { status: res.status, headers: res.headers, body };
  }
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/auth/me`);
      if (res.status === 401 || res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Server did not start in time");
}

test("FamilySpend End-to-End Acceptance Suite", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "familyspend-e2e-"));
  const dbPath = path.join(tmpDir, "test.db");
  const uploadDir = path.join(tmpDir, "uploads");

  const serverProc = spawn(
    "npx",
    ["next", "start", "-H", "127.0.0.1", "-p", String(PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NEXT_DIST_DIR:
          process.env.NEXT_DIST_DIR ||
          (fs.existsSync(path.join(process.cwd(), ".next-prod"))
            ? ".next-prod"
            : ".next"),
        FAMILYSPEND_DB_PATH: dbPath,
        FAMILYSPEND_UPLOAD_DIR: uploadDir,
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  t.after(() => {
    serverProc.kill("SIGTERM");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await waitForServer(BASE_URL);

  const userA = new CookieClient();
  const userB = new CookieClient();
  const outsider = new CookieClient();

  let userAId = "";
  let userBId = "";
  let familyGroupId = "";
  let tripGroupId = "";
  let inviteToken = "";
  let groceriesCatId = "";
  let householdCatId = "";
  let foodCatId = "";
  let receiptExpenseId = "";
  let createdReceiptId = "";
  let memberExpenseId = "";

  await t.test("1. User registration, login, and password reset", async () => {
    const regA = await userA.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Ananya Rao",
        email: "ananya@example.com",
        password: "password123",
      }),
    });
    assert.equal(regA.status, 201);
    userAId = regA.body.user.user_id;
    assert.ok(userAId);

    const meA = await userA.request("/api/auth/me");
    assert.equal(meA.status, 200);
    assert.equal(meA.body.user.email, "ananya@example.com");

    // Test password reset flow on outsider account
    const regOut = await outsider.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Vikram Outsider",
        email: "outsider@example.com",
        password: "oldpassword",
      }),
    });
    assert.equal(regOut.status, 201);

    const forgot = await outsider.request("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "outsider@example.com" }),
    });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.body.resetToken);

    const reset = await outsider.request("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: forgot.body.resetToken,
        newPassword: "newpassword99",
      }),
    });
    assert.equal(reset.status, 200);

    const loginOut = await outsider.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "outsider@example.com",
        password: "newpassword99",
      }),
    });
    assert.equal(loginOut.status, 200);
  });

  await t.test("2 & 3. User creates group and invites another user", async () => {
    const createGroup = await userA.request("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        group_name: "Home Expenses",
        description: "Monthly shared household",
        currency: "INR",
      }),
    });
    assert.equal(createGroup.status, 201);
    familyGroupId = createGroup.body.group.group_id;
    assert.equal(createGroup.body.group.role, "admin");

    const inv = await userA.request(`/api/groups/${familyGroupId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invited_email: "rohan@example.com" }),
    });
    assert.equal(inv.status, 201);
    inviteToken = inv.body.invitation.invitation_token;
    assert.ok(inviteToken);
  });

  await t.test("4. Invited user registers and joins the group", async () => {
    const regB = await userB.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Rohan Verma",
        email: "rohan@example.com",
        password: "password456",
      }),
    });
    assert.equal(regB.status, 201);
    userBId = regB.body.user.user_id;

    // Verify userB sees pending invitation in /api/groups
    const groupsBefore = await userB.request("/api/groups");
    assert.equal(groupsBefore.status, 200);
    assert.equal(groupsBefore.body.pendingInvitations.length, 1);

    const accept = await userB.request(`/api/invitations/${inviteToken}/accept`, {
      method: "POST",
    });
    assert.equal(accept.status, 200);
    assert.equal(accept.body.group_id, familyGroupId);

    const details = await userB.request(`/api/groups/${familyGroupId}`);
    assert.equal(details.status, 200);
    assert.equal(details.body.members.length, 2);
    const cats = details.body.categories;
    groceriesCatId = cats.find((c) => c.category_name === "Groceries").category_id;
    householdCatId = cats.find((c) => c.category_name === "Household").category_id;
    foodCatId = cats.find((c) => c.category_name === "Food").category_id;
    assert.ok(groceriesCatId && householdCatId && foodCatId);
  });

  await t.test("5 & 8. Both users add expenses & assign paid_by != entered_by", async () => {
    // Custom category creation
    const customCat = await userB.request(`/api/groups/${familyGroupId}/categories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category_name: "Subscriptions" }),
    });
    assert.equal(customCat.status, 201);

    // User A records an expense paid by User B!
    const exp1 = await userA.request(`/api/groups/${familyGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 600,
        description: "Lunch at Sagar Ratna",
        category_id: foodCatId,
        payment_mode: "UPI",
        paid_by: userBId,
        date: "2026-12-10",
        notes: "Paid by Rohan, logged by Ananya",
      }),
    });
    assert.equal(exp1.status, 201);
    assert.equal(exp1.body.expense.paid_by, userBId);
    assert.equal(exp1.body.expense.entered_by, userAId);

    // User B records an expense paid by User B
    const exp2 = await userB.request(`/api/groups/${familyGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 400,
        description: "Dinner snacks",
        category_id: foodCatId,
        payment_mode: "Cash",
        paid_by: userBId,
        date: "2026-12-11",
      }),
    });
    assert.equal(exp2.status, 201);
    memberExpenseId = exp2.body.expense.expense_id;
  });

  await t.test("6 & 7. Multiple groups & switching updates dashboard figures", async () => {
    const createTrip = await userA.request("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        group_name: "Chennai Trip",
        currency: "INR",
      }),
    });
    assert.equal(createTrip.status, 201);
    tripGroupId = createTrip.body.group.group_id;

    const tripDetails = await userA.request(`/api/groups/${tripGroupId}`);
    const travelCatId = tripDetails.body.categories.find(
      (c) => c.category_name === "Travel"
    ).category_id;

    const addTripExp = await userA.request(`/api/groups/${tripGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 4500,
        description: "Train tickets",
        category_id: travelCatId,
        payment_mode: "Credit Card",
        paid_by: userAId,
        date: "2026-12-12",
      }),
    });
    assert.equal(addTripExp.status, 201);

    const dashFamily = await userA.request(
      `/api/groups/${familyGroupId}/dashboard?asOf=2026-12-13`
    );
    const dashTrip = await userA.request(
      `/api/groups/${tripGroupId}/dashboard?asOf=2026-12-13`
    );
    assert.equal(dashFamily.body.summary.total_spending, 1000);
    assert.equal(dashTrip.body.summary.total_spending, 4500);
  });

  await t.test("9, 10 & 11. Receipt upload, line items, discrepancy & NO double counting", async () => {
    const form = new FormData();
    form.append("merchant", "SuperMart Groceries");
    form.append("bill_date", "2026-12-12");
    form.append("total_amount", "1250");
    form.append("payment_mode", "Debit Card");
    form.append("paid_by", userAId);
    form.append("category_id", groceriesCatId);
    form.append(
      "items",
      JSON.stringify([
        { item_name: "Rice", quantity: 5, unit: "kg", unit_price: 70, total_price: 350, category_id: groceriesCatId },
        { item_name: "Toor dal", quantity: 2, unit: "kg", unit_price: 160, total_price: 320, category_id: groceriesCatId },
        { item_name: "Sunflower oil", quantity: 2, unit: "L", unit_price: 150, total_price: 300, category_id: groceriesCatId },
        { item_name: "Sugar", quantity: 2, unit: "kg", unit_price: 50, total_price: 100, category_id: groceriesCatId },
        { item_name: "Detergent", quantity: 1, unit: "unit", unit_price: 180, total_price: 180, category_id: householdCatId },
      ])
    );

    // Minimal valid 1x1 PNG bytes
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    form.append(
      "receipt_image",
      new Blob([pngBytes], { type: "image/png" }),
      "grocery-bill.png"
    );

    const uploadRes = await userA.request(`/api/groups/${familyGroupId}/receipts`, {
      method: "POST",
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    assert.equal(uploadRes.body.has_discrepancy, false);
    receiptExpenseId = uploadRes.body.expense_id;
    createdReceiptId = uploadRes.body.receipt.receipt_id;

    // Fetch receipt image as group member
    const imgRes = await userB.request(`/api/receipts/${createdReceiptId}/image`);
    assert.equal(imgRes.status, 200);

    // Discrepancy test: items sum 200 vs receipt total 250
    const mismatchRes = await userA.request(`/api/groups/${familyGroupId}/receipts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant: "Corner Shop",
        bill_date: "2026-12-12",
        total_amount: 250,
        payment_mode: "Cash",
        paid_by: userAId,
        category_id: groceriesCatId,
        items: [
          { item_name: "Bread", quantity: 2, unit: "pack", unit_price: 50, total_price: 100, category_id: groceriesCatId },
          { item_name: "Eggs", quantity: 1, unit: "dozen", unit_price: 100, total_price: 100, category_id: groceriesCatId },
        ],
      }),
    });
    assert.equal(mismatchRes.status, 201);
    assert.equal(mismatchRes.body.has_discrepancy, true);
    assert.equal(mismatchRes.body.discrepancy, 50);

    // Verify NO double counting:
    // Previously 600 + 400 = 1000. Adding 1250 + 250 => 2500 total!
    const dash = await userA.request(
      `/api/groups/${familyGroupId}/dashboard?asOf=2026-12-13`
    );
    assert.equal(dash.body.summary.total_spending, 2500);

    // Category attribution:
    // Groceries: 350+320+300+100 (from bill 1) + 200 + 50 remainder (from bill 2) = 1320
    // Household: 180 (detergent line item from bill 1!)
    // Food: 600 + 400 = 1000
    // Sum: 1320 + 180 + 1000 = 2500 (exact match!)
    const grocCat = dash.body.categorySummary.find(
      (c) => c.category_name === "Groceries"
    );
    const houseCat = dash.body.categorySummary.find(
      (c) => c.category_name === "Household"
    );
    assert.equal(grocCat.amount, 1320);
    assert.equal(houseCat.amount, 180);
  });

  await t.test("12 & 13. Monthly reports & spending increase alerts", async () => {
    // Seed previous month (Nov 2026) baseline for Food (₹400 on Nov 05) and Groceries (₹1200 on Nov 05)
    // Current Dec (up to Dec 13):
    //   Food: 1000 vs Nov 400 -> +600 (+150%) => SHOULD ALERT (>20% AND >=500)
    //   Groceries: 1320 vs Nov 1200 -> +120 (+10%) => SHOULD NOT ALERT
    //   Household: 180 vs Nov 0 -> NO baseline => SHOULD NOT ALERT
    const novFood = await userA.request(`/api/groups/${familyGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 400,
        description: "Nov lunch",
        category_id: foodCatId,
        payment_mode: "UPI",
        paid_by: userAId,
        date: "2026-11-05",
      }),
    });
    assert.equal(novFood.status, 201);

    const novGroc = await userA.request(`/api/groups/${familyGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 1200,
        description: "Nov groceries",
        category_id: groceriesCatId,
        payment_mode: "UPI",
        paid_by: userAId,
        date: "2026-11-05",
      }),
    });
    assert.equal(novGroc.status, 201);

    // Also add a late-month Nov expense (Nov 25) that MUST be ignored when comparing equivalent elapsed 13 days!
    const novLateFood = await userA.request(`/api/groups/${familyGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 5000,
        description: "Nov 25 banquet",
        category_id: foodCatId,
        payment_mode: "UPI",
        paid_by: userAId,
        date: "2026-11-25",
      }),
    });
    assert.equal(novLateFood.status, 201);

    const reports = await userA.request(
      `/api/groups/${familyGroupId}/reports?startDate=2026-12-01&endDate=2026-12-31&asOf=2026-12-13`
    );
    assert.equal(reports.status, 200);
    assert.equal(reports.body.monthlySummary.total_expenditure, 2500);
    assert.equal(reports.body.monthlySummary.transaction_count, 4);

    // Member-wise check: User B paid 1000 (40%), User A paid 1500 (60%), User A entered 2100, User B entered 400
    const memA = reports.body.memberAnalysis.find((m) => m.user_id === userAId);
    const memB = reports.body.memberAnalysis.find((m) => m.user_id === userBId);
    assert.equal(memA.paid_amount, 1500);
    assert.equal(memA.entered_amount, 2100);
    assert.equal(memB.paid_amount, 1000);
    assert.equal(memB.entered_amount, 400);

    // Alerts check: Only Food should alert (+600, +150%) because Nov 25 is outside elapsed 13 days!
    assert.equal(reports.body.spendingAlerts.length, 1);
    assert.equal(reports.body.spendingAlerts[0].category_name, "Food");
    assert.equal(reports.body.spendingAlerts[0].previous_amount, 400);
    assert.equal(reports.body.spendingAlerts[0].current_amount, 1000);
    assert.equal(reports.body.spendingAlerts[0].absolute_increase, 600);
    assert.equal(reports.body.spendingAlerts[0].percentage_increase, 150);
  });

  await t.test("14. Group isolation & permission enforcement", async () => {
    // Outsider cannot read group, dashboard, expenses, receipts, or receipt image
    const gRes = await outsider.request(`/api/groups/${familyGroupId}`);
    assert.equal(gRes.status, 403);

    const dRes = await outsider.request(`/api/groups/${familyGroupId}/dashboard`);
    assert.equal(dRes.status, 403);

    const eRes = await outsider.request(`/api/groups/${familyGroupId}/expenses`);
    assert.equal(eRes.status, 403);

    const imgRes = await outsider.request(`/api/receipts/${createdReceiptId}/image`);
    assert.equal(imgRes.status, 403);

    // Non-admin member B cannot delete User A's expense, but CAN edit/delete own expense
    const delA = await userB.request(
      `/api/groups/${familyGroupId}/expenses/${receiptExpenseId}`,
      { method: "DELETE" }
    );
    assert.equal(delA.status, 403);

    const editB = await userB.request(
      `/api/groups/${familyGroupId}/expenses/${memberExpenseId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "Updated by Rohan" }),
      }
    );
    assert.equal(editB.status, 200);
  });

  await t.test("15. Persistence across logout and re-login", async () => {
    const logoutRes = await userA.request("/api/auth/logout", {
      method: "POST",
    });
    assert.equal(logoutRes.status, 200);

    const unauth = await userA.request("/api/groups");
    assert.equal(unauth.status, 401);

    const loginAgain = await userA.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ananya@example.com",
        password: "password123",
      }),
    });
    assert.equal(loginAgain.status, 200);

    const groupsAfter = await userA.request("/api/groups");
    assert.equal(groupsAfter.status, 200);
    assert.equal(groupsAfter.body.groups.length, 2);

    const searchRes = await userA.request(
      `/api/groups/${familyGroupId}/expenses?q=Rice`
    );
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.expenses.length, 1);
    assert.equal(searchRes.body.expenses[0].expense_id, receiptExpenseId);
  });

  await t.test("16. App pages render cleanly over HTTP", async () => {
    for (const p of ["/", "/reports", "/expenses", "/groups", "/login", "/register"]) {
      const res = await userA.request(p);
      assert.equal(res.status, 200, `Expected 200 for ${p}`);
      assert.ok(String(res.body).includes("FamilySpend"));
    }
  });
});
