import "server-only";
import bcrypt from "bcryptjs";
import { User, type UserDoc } from "@/db/models/User";
import { connectDb } from "@/db/client";

export type PlainUser = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  sessionVersion: number;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<UserDoc, "_id"> & { _id: { toString(): string } };

function toPlain(u: Lean): PlainUser {
  return {
    id: u._id.toString(),
    email: u.email,
    name: u.name,
    passwordHash: u.passwordHash,
    // Users created before session versioning have no field: treat as 0.
    sessionVersion: u.sessionVersion ?? 0,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

const BCRYPT_ROUNDS = 12;

export type CreateUserInput = {
  email: string;
  password: string;
  name: string;
};

export async function createUser(input: CreateUserInput): Promise<PlainUser> {
  await connectDb();
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const created = await User.create({
    email: input.email.trim().toLowerCase(),
    name: input.name.trim(),
    passwordHash,
  });
  return toPlain(created.toObject() as unknown as Lean);
}

export async function findUserByEmail(email: string): Promise<PlainUser | null> {
  await connectDb();
  const doc = await User.findOne({ email: email.trim().toLowerCase() })
    .collation({ locale: "en", strength: 2 })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export async function findUserById(id: string): Promise<PlainUser | null> {
  await connectDb();
  const doc = await User.findById(id).lean<Lean | null>().exec();
  return doc ? toPlain(doc) : null;
}

/**
 * Minimal per-request session check: does the user still exist, and which
 * session version is current? Projection keeps it to one tiny indexed read.
 */
export async function getSessionState(
  id: string,
): Promise<{ sessionVersion: number } | null> {
  await connectDb();
  const doc = await User.findById(id, { sessionVersion: 1 })
    .lean<{ sessionVersion?: number } | null>()
    .exec();
  return doc ? { sessionVersion: doc.sessionVersion ?? 0 } : null;
}

/**
 * A valid cost-12 bcrypt hash of a random secret nobody knows. Compared
 * against when the account doesn't exist, so "unknown email" and "wrong
 * password" take the same time and can't be told apart.
 */
const DUMMY_HASH =
  "$2b$12$a9G5lN2kKObYaZMpODG1tO/1.sRdmc15ZJYUkv2AQQ0Y2RILlMjQu";

export async function verifyPassword(
  plain: string,
  hash: string | null | undefined,
): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(plain, DUMMY_HASH);
    return false;
  }
  return bcrypt.compare(plain, hash);
}

/** Burn the same bcrypt time as a real hash (used on paths that skip hashing). */
export async function equalizeHashTiming(plain: string): Promise<void> {
  await bcrypt.compare(plain, DUMMY_HASH);
}

/** Changing the password also revokes every existing session. */
export async function updatePassword(
  id: string,
  newPassword: string,
): Promise<boolean> {
  await connectDb();
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  const res = await User.updateOne(
    { _id: id },
    { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
  ).exec();
  return res.modifiedCount === 1;
}

/** Invalidate every issued session for this user ("sign out everywhere"). */
export async function bumpSessionVersion(id: string): Promise<boolean> {
  await connectDb();
  const res = await User.updateOne(
    { _id: id },
    { $inc: { sessionVersion: 1 } },
  ).exec();
  return res.modifiedCount === 1;
}

export async function updateName(
  id: string,
  name: string,
): Promise<boolean> {
  await connectDb();
  const res = await User.updateOne({ _id: id }, { name: name.trim() }).exec();
  return res.modifiedCount === 1;
}

export async function deleteUser(id: string): Promise<boolean> {
  await connectDb();
  const res = await User.deleteOne({ _id: id }).exec();
  return res.deletedCount === 1;
}

export async function countUsers(): Promise<number> {
  await connectDb();
  return User.countDocuments().exec();
}
