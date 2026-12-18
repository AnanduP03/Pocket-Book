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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  availableActions,
  scopeFor,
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
  const out: string[] = [];
  for (const [key, res] of Object.entries(API_RESOURCES)) {
    const url = `${baseUrl}${res.path}`;
    if (res.methods.read && token.scopes.includes(scopeFor(key, "read"))) {
      out.push(
        `${res.methods.read}  ${url}`,
        `scope: ${scopeFor(key, "read")}`,
      );
      if (res.query?.length) {
        out.push(
          `query: ${res.query
            .map((q) => `${q.name}${q.optional ? "?" : ""}=${q.type}`)
            .join(", ")}`,
        );
      }
      if (res.returns) out.push(`returns: ${res.returns}`);
      out.push("");
    }
    if (
      res.methods.write &&
      res.body &&
      token.scopes.includes(scopeFor(key, "write"))
    ) {
      const body = res.body
        .map((f) => `  ${f.name}${f.optional ? "?" : ""}: ${f.type}`)
        .join(",\n");
      out.push(
        `${res.methods.write} ${url}`,
        `scope: ${scopeFor(key, "write")}`,
        `body: {\n${body}\n}`,
        "",
      );
    }
  }
  return out.join("\n").trim();
}

function scopeSummary(token: PlainApiToken): string[] {
  return token.scopes.slice().sort();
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
      toast.success("Token revoked");
      router.refresh();
    },
    onError: (err) => toast.error(err.message),
  });

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed — select and copy manually");
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-input)] bg-(--accent)/30"
            >
              <KeyRound className="h-3.5 w-3.5 text-(--text)" />
            </span>
            <div>
              <CardTitle>API tokens</CardTitle>
              <CardDescription>
                Personal access tokens let external tools (e.g. an iOS Shortcut)
                call the API on your behalf. Each token is scoped per endpoint
                and shown only once.
              </CardDescription>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              resetForm();
              setGenOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Generate
          </Button>
        </div>
      </CardHeader>

      {tokens.length === 0 ? (
        <p className="text-sm text-(--muted)">
          No tokens yet. Generate one to start calling the API.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tokens.map((t) => (
            <li
              key={t.id}
              className="rounded-[var(--radius-input)] border border-(--border) bg-(--surface-2)/40 p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-(--text)">{t.name}</span>
                    <span className="font-mono text-xs text-(--muted)">
                      pb_••••{t.last4}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {scopeSummary(t).map((s) => (
                      <Badge key={s} tone="muted" className="font-mono">
                        {s}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-caption text-(--muted)">
                    Created {fmtDate(t.createdAt)} · Last used{" "}
                    {t.lastUsedAt ? fmtDate(t.lastUsedAt) : "never"} ·{" "}
                    {t.expiresAt
                      ? `Expires ${fmtDate(t.expiresAt)}`
                      : "No expiry"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setOpenDocsId((cur) => (cur === t.id ? null : t.id))
                    }
                  >
                    <Code className="h-3.5 w-3.5" aria-hidden />
                    {openDocsId === t.id ? "Hide" : "Docs"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(t.id)}
                    aria-label={`Revoke ${t.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </div>

              {openDocsId === t.id ? (
                <pre className="mt-3 overflow-x-auto rounded-[var(--radius-input)] border border-(--border) bg-(--bg) p-3 font-mono text-caption leading-relaxed text-(--text)">
                  {docLines(t, baseUrl)}
                </pre>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {/* Generate dialog */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent>
          <DialogTitle>Generate API token</DialogTitle>
          <DialogDescription>
            Grant the least access the tool needs. Read = GET, Write = POST.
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
            <Label>Permissions</Label>
            <div className="flex flex-col gap-2">
              {API_RESOURCE_KEYS.map((key) => {
                const res = API_RESOURCES[key]!;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-input)] border border-(--border) px-3 py-2"
                  >
                    <span className="text-sm text-(--text)">{res.label}</span>
                    <div className="flex items-center gap-4">
                      {availableActions(res).map((action) => {
                        const scope = scopeFor(key, action);
                        return (
                          <label
                            key={action}
                            className="flex items-center gap-1.5 text-xs text-(--muted)"
                          >
                            <input
                              type="checkbox"
                              checked={selectedScopes.includes(scope)}
                              onChange={(e) =>
                                toggleScope(scope, e.target.checked)
                              }
                            />
                            {action === "read" ? "Read" : "Write"}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Expiration</Label>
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
              variant="outline"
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
              {createMutation.isPending ? "Generating…" : "Generate token"}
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
            somewhere safe — you can’t view it again.
          </DialogDescription>
          <div className="flex items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded-[var(--radius-input)] border border-(--border) bg-(--bg) px-3 py-2 font-mono text-xs text-(--text)">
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
    </Card>
  );
}
