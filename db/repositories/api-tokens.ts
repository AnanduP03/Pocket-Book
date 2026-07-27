import "server-only";
import { ApiToken, type ApiTokenDoc } from "@/db/models/ApiToken";
import { connectDb } from "@/db/client";

/** Safe shape for the settings UI — never includes the hash. */
export type PlainApiToken = {
  id: string;
  name: string;
  last4: string;
  scopes: string[];
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Minimal record resolved on the API request path. */
export type ApiTokenAuth = {
  id: string;
  userId: string;
  scopes: string[];
  expiresAt: Date | null;
};

type Lean = Omit<ApiTokenDoc, "_id" | "userId"> & {
  _id: { toString(): string };
  userId: { toString(): string };
};

function toPlain(t: Lean): PlainApiToken {
  return {
    id: t._id.toString(),
    name: t.name,
    last4: t.last4,
    scopes: Array.isArray(t.scopes) ? [...t.scopes] : [],
    expiresAt: t.expiresAt ?? null,
    lastUsedAt: t.lastUsedAt ?? null,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

export type NewApiTokenInput = {
  name: string;
  scopes: string[];
  expiresAt: Date | null;
  tokenHash: string;
  last4: string;
};

export async function createApiToken(
  userId: string,
  input: NewApiTokenInput,
): Promise<PlainApiToken> {
  await connectDb();
  const created = await ApiToken.create({ ...input, userId });
  return toPlain(created.toObject() as unknown as Lean);
}

export async function listApiTokens(userId: string): Promise<PlainApiToken[]> {
  await connectDb();
  const docs = await ApiToken.find({ userId })
    .sort({ createdAt: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export async function findApiTokenByHash(
  tokenHash: string,
): Promise<ApiTokenAuth | null> {
  await connectDb();
  const doc = await ApiToken.findOne({ tokenHash }).lean<Lean | null>().exec();
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    scopes: Array.isArray(doc.scopes) ? [...doc.scopes] : [],
    expiresAt: doc.expiresAt ?? null,
  };
}

export async function deleteApiToken(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectDb();
  const res = await ApiToken.deleteOne({ _id: id, userId }).exec();
  return res.deletedCount === 1;
}

/** Fire-and-forget stamp of the last request time; failures are swallowed. */
export async function touchLastUsed(id: string): Promise<void> {
  try {
    await connectDb();
    await ApiToken.updateOne({ _id: id }, { lastUsedAt: new Date() }).exec();
  } catch {
    // best-effort; never block the request on this
  }
}
