/**
 * Security Rule Payload Verification Suite (Dirty Dozen)
 * Run alongside Firestore Emulator when testing rule invariants locally.
 */
import assert from "node:assert/strict";

export interface RuleTestCase {
  name: string;
  collection: string;
  docId: string;
  operation: "get" | "list" | "create" | "update" | "delete";
  payload?: Record<string, unknown>;
  expected: "DENY";
}

export const DIRTY_DOZEN_PAYLOADS: RuleTestCase[] = [
  {
    name: "1. Unknown collection write is denied by catch-all",
    collection: "admin_roles",
    docId: "attacker",
    operation: "create",
    payload: { isAdmin: true },
    expected: "DENY",
  },
  {
    name: "2. Listing /accounts collection is denied",
    collection: "accounts",
    docId: "",
    operation: "list",
    expected: "DENY",
  },
  {
    name: "3. Reading /feedback documents is denied (write-only dropbox)",
    collection: "feedback",
    docId: "fb-1",
    operation: "get",
    expected: "DENY",
  },
  {
    name: "4. Account userId mismatch rejected",
    collection: "accounts",
    docId: "alice_py",
    operation: "create",
    payload: {
      userId: "bob_py",
      username: "alice_py",
      passwordHash: "pbkdf2_sha256$100000$00$00",
      createdAt: Date.now(),
    },
    expected: "DENY",
  },
  {
    name: "5. Shadow field on account rejected by hasOnly",
    collection: "accounts",
    docId: "alice_py",
    operation: "create",
    payload: {
      userId: "alice_py",
      username: "alice_py",
      passwordHash: "pbkdf2_sha256$100000$00$00",
      role: "admin",
      createdAt: Date.now(),
    },
    expected: "DENY",
  },
  {
    name: "6. Oversized passwordHash (> 200 chars) rejected",
    collection: "accounts",
    docId: "alice_py",
    operation: "create",
    payload: {
      userId: "alice_py",
      username: "alice_py",
      passwordHash: "x".repeat(250),
      createdAt: Date.now(),
    },
    expected: "DENY",
  },
  {
    name: "7. Account update modifying immutable createdAt rejected",
    collection: "accounts",
    docId: "alice_py",
    operation: "update",
    payload: {
      createdAt: 1,
    },
    expected: "DENY",
  },
  {
    name: "8. Deleting /feedback document rejected",
    collection: "feedback",
    docId: "fb-1",
    operation: "delete",
    expected: "DENY",
  },
  {
    name: "9. Invalid feedback category rejected",
    collection: "feedback",
    docId: "fb-2",
    operation: "create",
    payload: {
      id: "fb-2",
      category: "invalid_cat",
      message: "Hello team",
      recipient: "ishizakitechservices@gmail.com",
      createdAt: Date.now(),
    },
    expected: "DENY",
  },
  {
    name: "10. Oversized feedback message (> 2000 chars) rejected",
    collection: "feedback",
    docId: "fb-3",
    operation: "create",
    payload: {
      id: "fb-3",
      category: "bug",
      message: "A".repeat(2500),
      recipient: "ishizakitechservices@gmail.com",
      createdAt: Date.now(),
    },
    expected: "DENY",
  },
  {
    name: "11. Cloud file with ghost field rejected",
    collection: "files",
    docId: "file-alice-1",
    operation: "create",
    payload: {
      id: "file-alice-1",
      userId: "alice_py",
      name: "main.py",
      code: "print('hi')",
      updatedAt: Date.now(),
      isAdmin: true,
    },
    expected: "DENY",
  },
  {
    name: "12. Junk document ID fails isValidId()",
    collection: "shared_snippets",
    docId: "bad/id/../../" + "x".repeat(200),
    operation: "create",
    payload: {
      id: "bad",
      code: "print(1)",
      createdAt: Date.now(),
    },
    expected: "DENY",
  },
];

assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12);
