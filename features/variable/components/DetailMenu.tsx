"use client";

import { useRef, useState, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type DetailOption = { value: string; label: string };

type Props = {
  /** What it sets, e.g. "Paid with"; read out before the value. */
  name: string;
  value: string;
  /** Shown on the button. */
  text: string;
  options: readonly DetailOption[];
  onChange: (value: string) => void;
  /** Nothing chosen (no group): quieter text. */
  empty?: boolean | undefined;
  /** A line under the choices. */
  hint?: ReactNode;
  className?: string | undefined;
};

/** One expense detail as a small button showing its value; tap for the choices. */
export function DetailMenu({ name, value, text, options, onChange, empty = false, hint, className }: Props) {
  const [open, setOpen] = useState(false);
  const mouse = useRef(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        // Radix opens on press. On touch wait for the tap, so a scroll that
        // starts on the button doesn't open the menu.
        onPointerDown={(e) => {
          mouse.current = e.pointerType === "mouse";
          if (!mouse.current) e.preventDefault();
        }}
        onClick={() => {
          if (!mouse.current) setOpen(true);
        }}
        aria-label={`${name}: ${text}. Change`}
        className={cn(
          "inline-flex min-h-11 min-w-0 items-center gap-1 rounded-full border border-(--border) bg-(--surface-2)/40 pr-2 pl-3 text-sm font-medium transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring) data-[state=open]:bg-(--surface-2)",
          empty ? "text-(--muted)" : "text-(--text)",
          className,
        )}
      >
        <span className="truncate">{text}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-(--muted)" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={12}
        className="max-h-(--radix-dropdown-menu-content-available-height) max-w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto"
      >
        <Menu.RadioGroup value={value} onValueChange={onChange} aria-label={name}>
          {options.map((o) => (
            <Menu.RadioItem
              key={o.value}
              value={o.value}
              className="flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-input px-3 text-sm outline-none data-[highlighted]:bg-(--surface-2) pointer-fine:min-h-9"
            >
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              <Menu.ItemIndicator>
                <Check className="h-4 w-4 text-(--accent-text)" aria-hidden />
              </Menu.ItemIndicator>
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
        {hint ? <p className="border-t border-(--border) px-3 py-2 text-xs text-(--muted)">{hint}</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
