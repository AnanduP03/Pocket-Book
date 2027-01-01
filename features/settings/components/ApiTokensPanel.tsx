"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  KeyRound,
  Plus,
  Trash2,
  Copy,
  Code,
  TriangleAlert,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ShortcutSetup } from "@/features/settings/components/ShortcutSetup";
import { ConfirmDialog } from "@/features/shared/components/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { FormError } from "@/components/ui/form-field";
import {
  API_RESOURCES,
  API_RESOURCE_KEYS,
  actionForMethod,
  availableActions,
  scopeFor,
  type ApiField,
  type ScopeAction,
} from "@/lib/api-tokens/registry";
import {
  TOKEN_EXPIRY_PRESETS,
  type TokenExpiryPreset,
} from "@/features/settings/schema";
import {
  createTokenAction,
  deleteTokenAction,
} from "@/features/settings/actions/tokens";
import type { PlainApiToken } from "@/db/repositories/api-tokens";

const EXPIRY_LABELS: Record<TokenExpiryPreset, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "60d": "60 days",
  "90d": "90 days",
  "1y": "1 year",
  custom: "Custom date…",
  never: "No expiration",
};

function fmtDate(d: Date | string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Build the developer-style docs block for one token's granted scopes. */
function docLines(token: PlainApiToken, baseUrl: string): string {
  const list = (fields: ApiField[]) =>
    fields.map((f) => `  ${f.name}${f.optional ? "?" : ""}: ${f.type}`).join("\n");
  return API_RESOURCE_KEYS.flatMap((key) =>
    API_RESOURCES[key].endpoints
      .filter((e) => token.scopes.includes(scopeFor(key, actionForMethod(e.method))))
      .map((e) =>
        [
          `${e.method} ${baseUrl}${e.path}`,
          e.summary,
          ...(e.headers?.length ? [`headers:\n${list(e.headers)}`] : []),
          ...(e.query?.length ? [`query:\n${list(e.query)}`] : []),
          ...(e.body?.length ? [`body:\n${list(e.body)}`] : []),
          ...(e.returns ? [`returns: ${e.returns}`] : []),
        ].join("\n"),
      ),
  ).join("\n\n");
}

const ACTION_LABEL: Record<ScopeAction, string> = {
  read: "Read",
  write: "Add",
  change: "Edit and delete",
};

/** "Spending: read, add. Categories: read." in the user's words. */
function scopeSummary(token: PlainApiToken): string {
  const parts: string[] = [];
  for (const key of API_RESOURCE_KEYS) {
    const res = API_RESOURCES[key]!;
    const acts = availableActions(res).filter((a) => token.scopes.includes(scopeFor(key, a)));
    if (acts.length === 0) continue;
    parts.push(`${res.label}: ${acts.map((a) => ACTION_LABEL[a].toLowerCase()).join(", ")}`);
  }
  return parts.length ? `${parts.join(". ")}.` : "No access";
}

export function ApiTokensPanel({
  initial,
  baseUrl,
}: {
  initial: PlainApiToken[];
  baseUrl: string;
}) {
  const router = useRouter();
  const [tokens, setTokens] = useState<PlainApiToken[]>(initial);
  const [genOpen, setGenOpen] = useState(false);
  const [openDocsId, setOpenDocsId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<PlainApiToken | null>(null);
  const [revealed, setRevealed] = useState<{
    secret: string;
    name: string;
  } | null>(null);

  // generate-form state
  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<TokenExpiryPreset>("30d");
  const [customDate, setCustomDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  function resetForm() {
    setName("");
    setSelectedScopes([]);
    setExpiry("30d");
    setCustomDate("");
    setFormError(null);
  }

  function toggleScope(scope: string, on: boolean) {
    setSelectedScopes((prev) =>
      on ? [...new Set([...prev, scope])] : prev.filter((s) => s !== scope),
    );
  }

  const createMutation = useMutation({
    mutationFn: () =>
      createTokenAction({
        name,
        scopes: selectedScopes,
        expiry,
        customDate:
          expiry === "custom" && customDate ? new Date(customDate) : null,
      }),
    onSuccess: (res) => {
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      setTokens((prev) => [res.data.token, ...prev]);
      setGenOpen(false);
      setRevealed({ secret: res.data.secret, name: res.data.token.name });
      resetForm();
      router.refresh();
    },
    onError: (err) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTokenAction(id),
    onSuccess: (res, id) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      setTokens((prev) => prev.filter((t) => t.id !== id));
      setRevoking(null);
      toast.success("Token revoked");
      router.refresh();
    },
    onError: (err) => toast.error(err.message),
  });

  function openGenerate() {
    resetForm();
    setGenOpen(true);
  }

  /** The New token form, filled in for the iPhone Shortcut. */
  function openForShortcut() {
    openGenerate();
    setName("iPhone Shortcut");
    setSelectedScopes([scopeFor("log", "write")]);
    setExpiry("1y");
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Couldn't copy. Select the token and copy it yourself.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ShortcutSetup onMakeToken={openForShortcut} />
      {tokens.length === 0 ? (
        <EmptyState
          icon={<KeyRound />}
          title="No tokens yet"
          description="Each app or Shortcut you connect gets its own, so you can revoke one without the others."
          action={
            <Button type="button" onClick={openGenerate}>
              <Plus className="h-4 w-4" aria-hidden /> New token
            </Button>
          }
        />
      ) : (
        <>
          <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-(--text)">{t.name}</span>
                    <span className="text-xs text-(--muted)">{scopeSummary(t)}</span>
                    <span className="text-xs text-(--muted)">
                      {t.lastUsedAt ? `Last used ${fmtDate(t.lastUsedAt)}` : "Never used"}
                      {", "}
                      {t.expiresAt ? `expires ${fmtDate(t.expiresAt)}` : "never expires"}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-expanded={openDocsId === t.id}
                      onClick={() => setOpenDocsId((cur) => (cur === t.id ? null : t.id))}
                    >
                      <Code className="h-3.5 w-3.5" aria-hidden />
                      {openDocsId === t.id ? "Hide" : "How to use"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={deleteMutation.isPending}
                      onClick={() => setRevoking(t)}
                      aria-label={`Revoke ${t.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </div>
                {openDocsId === t.id ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs text-(--muted)">
                      Send it as <code className="font-mono">Authorization: Bearer pb_…{t.last4}</code>.
                    </p>
                    <pre className="overflow-x-auto rounded-input border border-(--border) bg-(--bg) p-3 font-mono text-caption leading-relaxed text-(--text)">
                      {docLines(t, baseUrl)}
                    </pre>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <div>
            <Button type="button" variant="outline" onClick={openGenerate}>
              <Plus className="h-4 w-4" aria-hidden /> New token
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke ${revoking?.name ?? "token"}?`}
        description="Anything using it stops working straight away. This can't be undone."
        confirmLabel="Revoke"
        destructive
        busy={deleteMutation.isPending}
        onConfirm={() => {
          if (revoking) deleteMutation.mutate(revoking.id);
        }}
      />

      {/* Generate dialog */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent>
          <DialogTitle>New token</DialogTitle>
          <DialogDescription>
            Give it only what the app needs. You’ll see the token once, right after you make it.
          </DialogDescription>

          <div className="flex flex-col gap-2">
            <Label htmlFor="token-name">Name</Label>
            <Input
              id="token-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. iPhone Shortcut"
              maxLength={80}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>What it can do</Label>
            <div className="flex flex-col gap-2">
              {API_RESOURCE_KEYS.map((key) => {
                const res = API_RESOURCES[key]!;
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-(--border) px-3 py-2"
                  >
                    <span className="text-sm text-(--text)">{res.label}</span>
                    <div className="flex items-center gap-2">
                      {availableActions(res).map((action) => {
                        const scope = scopeFor(key, action);
                        const on = selectedScopes.includes(scope);
                        return (
                          <Chip
                            key={action}
                            selected={on}
                            aria-pressed={on}
                            aria-label={`${ACTION_LABEL[action]} ${res.label.toLowerCase()}`}
                            onClick={() => toggleScope(scope, !on)}
                          >
                            {on ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                            {ACTION_LABEL[action]}
                          </Chip>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Expires after</Label>
            <Select
              value={expiry}
              onValueChange={(v) => setExpiry(v as TokenExpiryPreset)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TOKEN_EXPIRY_PRESETS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {EXPIRY_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {expiry === "custom" ? (
              <Input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
              />
            ) : null}
            {expiry === "never" ? (
              <p className="flex items-center gap-1.5 text-xs text-(--muted)">
                <TriangleAlert className="h-3.5 w-3.5" aria-hidden />A token
                that never expires stays valid until you revoke it.
              </p>
            ) : null}
          </div>

          <FormError message={formError ?? undefined} />

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setGenOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => {
                setFormError(null);
                createMutation.mutate();
              }}
            >
              {createMutation.isPending ? "Making token…" : "Make token"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-time reveal dialog */}
      <Dialog
        open={revealed !== null}
        onOpenChange={(o) => {
          if (!o) setRevealed(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Copy your token now</DialogTitle>
          <DialogDescription>
            This is the only time “{revealed?.name}” will be shown. Store it
            somewhere safe. You can’t view it again.
          </DialogDescription>
          <div className="flex items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded-input border border-(--border) bg-(--bg) px-3 py-2 font-mono text-xs text-(--text)">
              {revealed?.secret}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => revealed && copySecret(revealed.secret)}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
              Copy
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setRevealed(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
