/** Wire shapes for API resources. Pure; dates as `YYYY-MM-DD`, stamps ISO. */
import { toApiDate } from "@/lib/api/response";

type VariableLike = {
  id: string;
  date: Date;
  amountPaise: number;
  currency: string;
  categoryId: string;
  note: string | null;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
};

export function serializeVariable(v: VariableLike) {
  return {
    id: v.id,
    date: toApiDate(v.date),
    amountPaise: v.amountPaise,
    currency: v.currency,
    categoryId: v.categoryId,
    note: v.note,
    tags: v.tags,
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt.toISOString(),
  };
}

type CategoryLike = {
  id: string;
  name: string;
  type: string;
  icon: string;
  color: string;
};

export function serializeCategory(c: CategoryLike) {
  return { id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color };
}
