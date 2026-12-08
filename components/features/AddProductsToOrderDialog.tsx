"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/hooks/useLanguage";
import { useOffline } from "@/hooks/useOffline";
import { Product } from "@/lib/types";
import {
  useAddProductsToOrderMutation,
  useListProductsQuery,
} from "@/stores/features/products/productsApi";
import { AlertCircle, Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Line = { key: number; productId: string; qty: string };

let lineKey = 0;
const newLine = (): Line => ({ key: ++lineKey, productId: "", qty: "1" });

/**
 * Give free products (fork, napkin…) for an existing order — e.g. it was
 * dine-in and is now takeaway. Only product stock changes; the order itself
 * (items, total, status) is never touched.
 */
export function AddProductsToOrderDialog({
  orderId,
  orderNumber,
  open,
  onOpenChange,
}: {
  orderId: string | null;
  orderNumber?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLanguage();
  const { isOffline } = useOffline();
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [wasOpen, setWasOpen] = useState(false);

  const { data: products = [] } = useListProductsQuery(undefined, {
    skip: !open,
  }) as { data?: Product[] };
  const [addProducts, { isLoading }] = useAddProductsToOrderMutation();

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setLines([newLine()]);
  }

  const updateLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderId) return;
    if (isOffline) return toast.error(t("create_order_products_offline"));

    // Merge duplicate products and validate against current stock
    const merged = new Map<string, number>();
    for (const line of lines) {
      if (!line.productId) return toast.error(t("products_product_required"));
      const qty = Number(line.qty);
      if (!Number.isInteger(qty) || qty <= 0) return toast.error(t("products_invalid_qty"));
      merged.set(line.productId, (merged.get(line.productId) ?? 0) + qty);
    }
    for (const [productId, qty] of merged) {
      const product = products.find((p) => p.id === productId);
      if (product && qty > product.quantity) {
        return toast.error(
          `${product.name}: ${t("products_insufficient").replace("{count}", String(product.quantity))}`
        );
      }
    }

    try {
      await addProducts({
        orderId,
        items: [...merged].map(([productId, qty]) => ({ productId, qty })),
      }).unwrap();
      toast.success(t("products_added_to_order"));
      onOpenChange(false);
    } catch (err) {
      const e = err as { data?: { message?: string; error?: string } };
      toast.error(e?.data?.message || e?.data?.error || "Failed to add products");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("products_add_to_order_title")}
            {orderNumber ? ` · ${orderNumber}` : ""}
          </DialogTitle>
          <DialogDescription>{t("products_add_to_order_desc")}</DialogDescription>
        </DialogHeader>

        {isOffline && (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {t("create_order_products_offline")}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-3">
          {lines.map((line) => (
            <div key={line.key} className="flex items-center gap-2">
              <Select
                value={line.productId}
                onValueChange={(v) => updateLine(line.key, { productId: v })}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder={t("products_select_product")} />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id} disabled={p.quantity <= 0}>
                      {p.name} ({p.quantity} {p.unit})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min={1}
                step={1}
                value={line.qty}
                onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                className="w-20"
                aria-label={t("products_quantity")}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-red-600"
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => setLines((ls) => [...ls, newLine()])}
          >
            <Plus className="h-4 w-4 mr-1" />
            {t("products_add_line")}
          </Button>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
              {t("products_cancel")}
            </Button>
            <Button type="submit" disabled={isLoading || isOffline || !orderId}>
              {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("products_add_to_order")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
