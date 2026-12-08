"use client";

import { Badge } from "@/components/ui/badge";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { useCanManageResource } from "@/hooks/useCanManageResource";
import { useLanguage } from "@/hooks/useLanguage";
import { formatDateLocal } from "@/lib/date-utils";
import type { TranslationKey } from "@/lib/i18n";
import { Product, ProductMovement, ProductMovementType } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ProductMovementsResult,
  ProductSummary,
  useCreateProductMutation,
  useDeleteProductMutation,
  useGetProductSummaryQuery,
  useListProductMovementsQuery,
  useListProductsQuery,
  useRecordProductReturnMutation,
  useUpdateProductMutation,
} from "@/stores/features/products/productsApi";
import { Staff, useListStaffQuery } from "@/stores/features/staff/staffApi";
import { Edit2, Loader2, Lock, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

const ALL = "all";

const TEXTAREA_CLASS =
  "flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring disabled:opacity-50 resize-y";

type ApiError = { data?: { message?: string; error?: string }; message?: string };

const errorMessage = (err: unknown, fallback: string): string => {
  const e = err as ApiError | undefined;
  return e?.data?.message || e?.data?.error || e?.message || fallback;
};

const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const parsePositiveInt = (value: string): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const parseNonNegativeInt = (value: string): number | null => {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n >= 0 ? n : null;
};

function useWaiters(): Staff[] {
  const { data } = useListStaffQuery({ role: "waiter", limit: 200 });
  return (data?.staff || []) as Staff[];
}

const staffId = (s: Staff) => s.id || s._id;

// -------------------------------------------------------------------------
// Main component
// -------------------------------------------------------------------------

export function ProductManagement() {
  const { t } = useLanguage();
  const { canManage, isLoading: isPermLoading, role } = useCanManageResource("products");

  const {
    data: products = [],
    isLoading,
    error,
    refetch,
  } = useListProductsQuery() as {
    data?: Product[];
    isLoading: boolean;
    error?: unknown;
    refetch: () => void;
  };

  const [tab, setTab] = useState("stock");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnProductId, setReturnProductId] = useState<string>("");
  // Tapping a product opens its details / history / return
  const [detailId, setDetailId] = useState<string | null>(null);
  const detailProduct = detailId ? products.find((p) => p.id === detailId) ?? null : null;

  const [deleteProduct] = useDeleteProductMutation();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (p: Product) => {
    setEditing(p);
    setFormOpen(true);
  };
  const openReturn = (productId = "") => {
    setReturnProductId(productId);
    setReturnOpen(true);
  };

  const handleDelete = async (p: Product) => {
    try {
      await deleteProduct(p.id).unwrap();
      toast.success(t("products_deleted"));
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete product"));
    }
  };

  const loadError = error ? errorMessage(error, t("products_load_error")) : null;

  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-slate-100">
            {t("products_title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("products_subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => openReturn()} disabled={products.length === 0}>
            <RotateCcw className="h-4 w-4 mr-2" />
            {t("products_return")}
          </Button>
          {canManage && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4 mr-2" />
              {t("products_add")}
            </Button>
          )}
        </div>
      </header>

      {role === "cashier" && !isPermLoading && !canManage && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          <Lock className="h-4 w-4 shrink-0" />
          {t("products_view_only")}
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full max-w-lg grid-cols-3">
          <TabsTrigger value="stock">{t("products_tab_stock")}</TabsTrigger>
          <TabsTrigger value="usage">{t("products_tab_usage")}</TabsTrigger>
          <TabsTrigger value="returns">{t("products_tab_returns")}</TabsTrigger>
        </TabsList>

        {/* ---------------- Stock ---------------- */}
        <TabsContent value="stock" className="flex flex-col gap-3 mt-3">
          {loadError && !isLoading && <ErrorState message={loadError} onRetry={refetch} />}

          {!isLoading && !loadError && products.length > 0 && (
            <div className="relative p-2 rounded-full border bg-white dark:bg-slate-800">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("products_search")}
                className="pl-10 pr-10 rounded-full"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {isLoading && <LoadingState />}

          {!isLoading && !loadError && filtered.length === 0 && (
            <EmptyState
              message={search ? t("products_no_records") : `${t("products_empty")}. ${t("products_empty_desc")}`}
              actionLabel={canManage && !search ? t("products_add") : undefined}
              onAction={canManage && !search ? openCreate : undefined}
            />
          )}

          {!isLoading && !loadError && filtered.length > 0 && (
            <>
              <p className="text-xs text-muted-foreground">{t("products_tap_hint")}</p>
              {/* Mobile cards */}
              <div className="lg:hidden space-y-3">
                {filtered.map((p) => (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailId(p.id)}
                    onKeyDown={(e) => e.key === "Enter" && setDetailId(p.id)}
                    className="soft-card p-4 flex flex-col gap-2 cursor-pointer hover:bg-accent/50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        {p.description && (
                          <p className="text-xs text-muted-foreground">{p.description}</p>
                        )}
                      </div>
                      <StockBadge product={p} />
                    </div>
                    <p className="text-sm">
                      {t("products_stock")}: <span className="font-semibold">{p.quantity}</span> {p.unit}
                    </p>
                    {p.note && (
                      <p className="text-xs text-muted-foreground line-clamp-2">📝 {p.note}</p>
                    )}
                    <ProductActions
                      product={p}
                      canManage={canManage}
                      onEdit={() => openEdit(p)}
                      onDelete={() => handleDelete(p)}
                    />
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden lg:flex flex-col soft-card overflow-hidden">
                <Table>
                  <TableHeader className="bg-white dark:bg-slate-800">
                    <TableRow>
                      <TableHead>{t("products_name")}</TableHead>
                      <TableHead>{t("products_stock")}</TableHead>
                      <TableHead>{t("products_unit")}</TableHead>
                      <TableHead>{t("products_low_stock_threshold")}</TableHead>
                      <TableHead>{t("products_note")}</TableHead>
                      <TableHead>{t("products_tab_stock")}</TableHead>
                      <TableHead className="text-right">&nbsp;</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((p) => (
                      <TableRow
                        key={p.id}
                        onClick={() => setDetailId(p.id)}
                        className="cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700"
                      >
                        <TableCell className="font-medium">
                          <div>{p.name}</div>
                          {p.description && (
                            <div className="text-xs text-muted-foreground">{p.description}</div>
                          )}
                        </TableCell>
                        <TableCell className="font-semibold">{p.quantity}</TableCell>
                        <TableCell>{p.unit}</TableCell>
                        <TableCell>{p.lowStockThreshold}</TableCell>
                        <TableCell className="max-w-[220px]">
                          <span className="text-sm text-muted-foreground line-clamp-2">
                            {p.note || "-"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <StockBadge product={p} />
                        </TableCell>
                        <TableCell className="text-right">
                          <ProductActions
                            product={p}
                            canManage={canManage}
                            onEdit={() => openEdit(p)}
                            onDelete={() => handleDelete(p)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </TabsContent>

        {/* ---------------- Usage ---------------- */}
        <TabsContent value="usage" className="mt-3">
          {tab === "usage" && <MovementsPanel type="ORDER_USE" products={products} showSummary />}
        </TabsContent>

        {/* ---------------- Returns ---------------- */}
        <TabsContent value="returns" className="mt-3">
          {tab === "returns" && <MovementsPanel type="RETURN" products={products} />}
        </TabsContent>
      </Tabs>

      <ProductFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        product={editing}
      />

      <ReturnProductDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        products={products}
        initialProductId={returnProductId}
      />

      <ProductDetailDialog
        product={detailProduct}
        products={products}
        canManage={canManage}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        onEdit={(p) => {
          setDetailId(null);
          openEdit(p);
        }}
      />
    </div>
  );
}

// -------------------------------------------------------------------------
// Small pieces
// -------------------------------------------------------------------------

function StockBadge({ product }: { product: Product }) {
  const { t } = useLanguage();
  return (
    <span
      className={cn(
        "text-xs px-2 py-0.5 rounded whitespace-nowrap",
        product.isLowStock
          ? "bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200"
          : "bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200"
      )}
    >
      {product.isLowStock ? `⚠ ${t("products_low_stock")}` : `✓ ${t("products_in_stock")}`}
    </span>
  );
}

function ProductActions({
  product,
  canManage,
  onEdit,
  onDelete,
}: {
  product: Product;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  if (!canManage) return null;
  return (
    // Stop clicks (including ones inside the delete dialog portal) from opening the detail view
    <div
      className="flex items-center justify-end gap-1"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {canManage && (
        <>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onEdit} title={t("products_edit")}>
            <Edit2 className="h-4 w-4" />
          </Button>
          <DeleteConfirmDialog
            title={t("products_delete_title")}
            description={t("products_delete_desc")}
            itemName={product.name}
            requireSecurityPin
            onConfirm={onDelete}
            trigger={
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            }
          />
        </>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------
// Create / edit dialog
// -------------------------------------------------------------------------

type FormState = {
  name: string;
  unit: string;
  quantity: string;
  lowStockThreshold: string;
  description: string;
  /** Note saved on the product */
  note: string;
  /** Reason for a stock change (only saved in the history) */
  adjustNote: string;
};

const emptyForm: FormState = {
  name: "",
  unit: "pcs",
  quantity: "0",
  lowStockThreshold: "0",
  description: "",
  note: "",
  adjustNote: "",
};

function ProductFormDialog({
  open,
  onOpenChange,
  product,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
}) {
  const { t } = useLanguage();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [createProduct, { isLoading: isCreating }] = useCreateProductMutation();
  const [updateProduct, { isLoading: isUpdating }] = useUpdateProductMutation();
  const saving = isCreating || isUpdating;

  // Reset the form whenever the dialog opens for a different product
  const key = open ? product?.id ?? "new" : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) {
      setForm(
        product
          ? {
              name: product.name,
              unit: product.unit,
              quantity: String(product.quantity),
              lowStockThreshold: String(product.lowStockThreshold),
              description: product.description || "",
              note: product.note || "",
              adjustNote: "",
            }
          : emptyForm
      );
    }
  }

  const set =
    (field: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const quantityChanged = product && form.quantity !== String(product.quantity);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return toast.error(t("products_name_required"));
    const quantity = parseNonNegativeInt(form.quantity);
    const lowStockThreshold = parseNonNegativeInt(form.lowStockThreshold || "0");
    if (quantity === null || lowStockThreshold === null) {
      return toast.error(t("products_invalid_qty"));
    }

    const payload = {
      name,
      unit: form.unit.trim() || "pcs",
      quantity,
      lowStockThreshold,
      description: form.description.trim(),
      note: form.note.trim(),
    };

    try {
      if (product) {
        await updateProduct({
          id: product.id,
          data: {
            ...payload,
            ...(quantityChanged && form.adjustNote.trim()
              ? { adjustNote: form.adjustNote.trim() }
              : {}),
          },
        }).unwrap();
        toast.success(t("products_updated"));
      } else {
        await createProduct(payload).unwrap();
        toast.success(t("products_created"));
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save product"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{product ? t("products_edit") : t("products_add")}</DialogTitle>
          <DialogDescription>{t("products_subtitle")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="product-name">{t("products_name")} *</Label>
            <Input id="product-name" value={form.name} onChange={set("name")} placeholder="Fork" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="product-qty">{t("products_quantity")} *</Label>
              <Input id="product-qty" type="number" min={0} step={1} value={form.quantity} onChange={set("quantity")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="product-unit">{t("products_unit")}</Label>
              <Input id="product-unit" value={form.unit} onChange={set("unit")} placeholder="pcs" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="product-low">{t("products_low_stock_threshold")}</Label>
            <Input id="product-low" type="number" min={0} step={1} value={form.lowStockThreshold} onChange={set("lowStockThreshold")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="product-desc">{t("products_description")}</Label>
            <Input id="product-desc" value={form.description} onChange={set("description")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="product-note">{t("products_note_optional")}</Label>
            <textarea
              id="product-note"
              value={form.note}
              onChange={set("note")}
              rows={3}
              maxLength={1000}
              className={TEXTAREA_CLASS}
            />
          </div>
          {quantityChanged && (
            <div className="grid gap-1.5">
              <Label htmlFor="product-adjust-note">{t("products_adjust_note")}</Label>
              <Input id="product-adjust-note" value={form.adjustNote} onChange={set("adjustNote")} />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              {t("products_cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {saving ? t("products_saving") : product ? t("products_save") : t("products_create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// -------------------------------------------------------------------------
// Return dialog: product, quantity, waiter, note
// -------------------------------------------------------------------------

function ReturnProductDialog({
  open,
  onOpenChange,
  products,
  initialProductId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  initialProductId: string;
  onSuccess?: () => void;
}) {
  const { t } = useLanguage();
  const waiters = useWaiters();
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [waiterId, setWaiterId] = useState("");
  const [note, setNote] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  const [recordReturn, { isLoading }] = useRecordProductReturnMutation();

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setProductId(initialProductId);
      setQty("1");
      setWaiterId("");
      setNote("");
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId) return toast.error(t("products_product_required"));
    const quantity = parsePositiveInt(qty);
    if (!quantity) return toast.error(t("products_invalid_qty"));
    if (!waiterId) return toast.error(t("products_waiter_required"));

    try {
      await recordReturn({
        productId,
        qty: quantity,
        waiterId,
        note: note.trim() || undefined,
      }).unwrap();
      toast.success(t("products_return_saved"));
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to record return"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("products_return_title")}</DialogTitle>
          <DialogDescription>{t("products_return_desc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>{t("products_product")} *</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger>
                <SelectValue placeholder={t("products_select_product")} />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({p.quantity} {p.unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="return-qty">{t("products_quantity")} *</Label>
            <Input id="return-qty" type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>{t("products_waiter")} *</Label>
            <Select value={waiterId} onValueChange={setWaiterId}>
              <SelectTrigger>
                <SelectValue placeholder={t("products_select_waiter")} />
              </SelectTrigger>
              <SelectContent>
                {waiters.map((w) => (
                  <SelectItem key={staffId(w)} value={staffId(w)}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="return-note">{t("products_note_optional")}</Label>
            <textarea
              id="return-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              className={TEXTAREA_CLASS}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
              {t("products_cancel")}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("products_record_return")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// -------------------------------------------------------------------------
// Product detail: Details tab → History tab (returns by default) + Return button
// -------------------------------------------------------------------------

const HISTORY_FILTERS: Array<{ value: string; labelKey: TranslationKey }> = [
  { value: "RETURN", labelKey: "products_tab_returns" },
  { value: "ORDER_USE", labelKey: "products_tab_usage" },
  { value: "CREATE,ADJUST", labelKey: "products_history_stock" },
  { value: ALL, labelKey: "products_history_all" },
];

const MOVEMENT_LABEL: Record<ProductMovementType, TranslationKey> = {
  CREATE: "products_type_create",
  ADJUST: "products_type_adjust",
  ORDER_USE: "products_type_order_use",
  RETURN: "products_type_return",
};

function ProductDetailDialog({
  product,
  products,
  canManage,
  onOpenChange,
  onEdit,
}: {
  product: Product | null;
  products: Product[];
  canManage: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (product: Product) => void;
}) {
  const { t } = useLanguage();
  const [tab, setTab] = useState("details");
  const [returnOpen, setReturnOpen] = useState(false);
  const [shownId, setShownId] = useState<string | null>(null);

  // Start on the Details tab every time a different product is opened
  const currentId = product?.id ?? null;
  if (currentId !== shownId) {
    setShownId(currentId);
    if (currentId) setTab("details");
  }

  return (
    <Dialog open={product !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        {product && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 flex-wrap">
                {product.name}
                <StockBadge product={product} />
              </DialogTitle>
              <DialogDescription>
                {t("products_stock")}: <span className="font-semibold text-foreground">{product.quantity}</span>{" "}
                {product.unit}
              </DialogDescription>
            </DialogHeader>

            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="details">{t("products_details")}</TabsTrigger>
                <TabsTrigger value="history">{t("products_history")}</TabsTrigger>
              </TabsList>

              <TabsContent value="details" className="mt-3">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <DetailRow label={t("products_stock")} value={`${product.quantity} ${product.unit}`} />
                  <DetailRow label={t("products_unit")} value={product.unit} />
                  <DetailRow label={t("products_low_stock_threshold")} value={String(product.lowStockThreshold)} />
                  <DetailRow label={t("products_last_updated")} value={product.updatedAt} />
                  {product.description && (
                    <DetailRow label={t("products_description")} value={product.description} wide />
                  )}
                  <DetailRow
                    label={t("products_note")}
                    value={product.note || t("products_no_note")}
                    muted={!product.note}
                    wide
                  />
                </dl>
              </TabsContent>

              <TabsContent value="history" className="mt-3">
                {tab === "history" && <ProductHistory productId={product.id} />}
              </TabsContent>
            </Tabs>

            <DialogFooter className="gap-2 sm:gap-2">
              {canManage && (
                <Button variant="outline" onClick={() => onEdit(product)}>
                  <Edit2 className="h-4 w-4 mr-2" />
                  {t("products_edit")}
                </Button>
              )}
              <Button onClick={() => setReturnOpen(true)}>
                <RotateCcw className="h-4 w-4 mr-2" />
                {t("products_return")}
              </Button>
            </DialogFooter>

            {/* Nested so it stacks above the detail dialog */}
            <ReturnProductDialog
              open={returnOpen}
              onOpenChange={setReturnOpen}
              products={products}
              initialProductId={product.id}
              onSuccess={() => setTab("history")}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DetailRow({
  label,
  value,
  wide = false,
  muted = false,
}: {
  label: string;
  value: string;
  wide?: boolean;
  muted?: boolean;
}) {
  return (
    <div className={cn(wide && "col-span-2")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("whitespace-pre-wrap break-words", muted ? "text-muted-foreground italic" : "font-medium")}>
        {value}
      </dd>
    </div>
  );
}

/** All-time history of one product, filterable by type (returns first). */
function ProductHistory({ productId }: { productId: string }) {
  const { t } = useLanguage();
  const [type, setType] = useState("RETURN");
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching, error, refetch } = useListProductMovementsQuery({
    productId,
    type: type === ALL ? undefined : type,
    page,
    limit: 20,
  }) as {
    data?: ProductMovementsResult;
    isLoading: boolean;
    isFetching: boolean;
    error?: unknown;
    refetch: () => void;
  };

  const rows: ProductMovement[] = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {HISTORY_FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={type === f.value ? "default" : "outline"}
            className="rounded-full"
            onClick={() => {
              setType(f.value);
              setPage(1);
            }}
          >
            {t(f.labelKey)}
          </Button>
        ))}
      </div>

      {!!error && !isLoading && (
        <ErrorState message={errorMessage(error, t("products_load_error"))} onRetry={refetch} />
      )}
      {isLoading && <LoadingState />}
      {!isLoading && !error && rows.length === 0 && <EmptyState message={t("products_no_records")} />}

      {!isLoading && !error && rows.length > 0 && (
        <ul className={cn("divide-y rounded-md border", isFetching && "opacity-60")}>
          {rows.map((m) => (
            <li key={m.id} className="px-3 py-2 text-sm flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={m.delta >= 0 ? "secondary" : "outline"}>
                    {t(MOVEMENT_LABEL[m.type])}
                  </Badge>
                  {m.waiterName && <span className="font-medium">{m.waiterName}</span>}
                  {m.orderNumber && (
                    <span className="text-xs text-muted-foreground">{m.orderNumber}</span>
                  )}
                </div>
                {m.note && <p className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap">📝 {m.note}</p>}
                <p className="text-xs text-muted-foreground mt-1">
                  {formatDateTime(m.createdAt)}
                  {m.performedByName ? ` · ${t("products_recorded_by")}: ${m.performedByName}` : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className={cn("font-semibold", m.delta >= 0 ? "text-green-600" : "text-red-600")}>
                  {m.delta >= 0 ? "+" : ""}
                  {m.delta}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("products_stock")}: {m.balanceAfter}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {t("products_previous")}
          </Button>
          <span>
            {t("products_page")
              .replace("{page}", String(pagination.page))
              .replace("{pages}", String(pagination.pages))}
          </span>
          <Button variant="outline" size="sm" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
            {t("products_next")}
          </Button>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------
// Movements (usage / returns) with filters, summary and pagination
// -------------------------------------------------------------------------

function MovementsPanel({
  type,
  products,
  showSummary = false,
}: {
  type: ProductMovementType;
  products: Product[];
  showSummary?: boolean;
}) {
  const { t } = useLanguage();
  const waiters = useWaiters();
  const today = formatDateLocal(new Date());
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [productId, setProductId] = useState(ALL);
  const [waiterId, setWaiterId] = useState(ALL);
  const [page, setPage] = useState(1);

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  const { data, isLoading, isFetching, error, refetch } = useListProductMovementsQuery({
    type,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    productId: productId === ALL ? undefined : productId,
    waiterId: waiterId === ALL ? undefined : waiterId,
    page,
    limit: 50,
  }) as {
    data?: ProductMovementsResult;
    isLoading: boolean;
    isFetching: boolean;
    error?: unknown;
    refetch: () => void;
  };

  const { data: summary } = useGetProductSummaryQuery(
    { startDate: startDate || undefined, endDate: endDate || undefined },
    { skip: !showSummary }
  ) as { data?: ProductSummary };

  const rows: ProductMovement[] = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="flex flex-col gap-3">
      {/* Filters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="grid gap-1">
          <Label className="text-xs">{t("products_from")}</Label>
          <Input type="date" value={startDate} max={endDate || undefined} onChange={(e) => resetPage(setStartDate)(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label className="text-xs">{t("products_to")}</Label>
          <Input type="date" value={endDate} min={startDate || undefined} onChange={(e) => resetPage(setEndDate)(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label className="text-xs">{t("products_product")}</Label>
          <Select value={productId} onValueChange={resetPage(setProductId)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("products_all_products")}</SelectItem>
              {products.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label className="text-xs">{t("products_waiter")}</Label>
          <Select value={waiterId} onValueChange={resetPage(setWaiterId)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("products_all_waiters")}</SelectItem>
              {waiters.map((w) => (
                <SelectItem key={staffId(w)} value={staffId(w)}>
                  {w.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Per-waiter summary (used vs returned) */}
      {showSummary && summary && summary.byWaiter.length > 0 && (
        <div className="soft-card p-3">
          <p className="text-sm font-semibold mb-2">{t("products_by_waiter")}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {summary.byWaiter.map((w) => (
              <div key={w.waiterId} className="rounded-md border px-3 py-2 text-sm flex justify-between gap-2">
                <span className="font-medium truncate">{w.waiterName || "-"}</span>
                <span className="text-muted-foreground whitespace-nowrap">
                  {t("products_used")} {w.used} · {t("products_returned")} {w.returned} ·{" "}
                  <span className="font-semibold text-foreground">
                    {t("products_net")} {w.net}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!!error && !isLoading && (
        <ErrorState message={errorMessage(error, t("products_load_error"))} onRetry={refetch} />
      )}
      {isLoading && <LoadingState />}
      {!isLoading && !error && rows.length === 0 && <EmptyState message={t("products_no_records")} />}

      {!isLoading && !error && rows.length > 0 && (
        <div className={cn("soft-card overflow-x-auto", isFetching && "opacity-60")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("products_date")}</TableHead>
                <TableHead>{t("products_product")}</TableHead>
                <TableHead>{t("products_quantity")}</TableHead>
                <TableHead>{t("products_waiter")}</TableHead>
                {type === "ORDER_USE" ? (
                  <TableHead>{t("products_order")}</TableHead>
                ) : (
                  <TableHead>{t("products_note")}</TableHead>
                )}
                <TableHead>{t("products_recorded_by")}</TableHead>
                <TableHead>{t("products_stock")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap text-sm">{formatDateTime(m.createdAt)}</TableCell>
                  <TableCell className="font-medium">{m.productName}</TableCell>
                  <TableCell>
                    <Badge variant={type === "RETURN" ? "secondary" : "outline"}>
                      {type === "RETURN" ? "+" : "-"}
                      {m.qty} {m.unit || ""}
                    </Badge>
                  </TableCell>
                  <TableCell>{m.waiterName || "-"}</TableCell>
                  <TableCell className="text-sm">
                    {type === "ORDER_USE" ? m.orderNumber || "-" : m.note || "-"}
                  </TableCell>
                  <TableCell className="text-sm">{m.performedByName || "-"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{m.balanceAfter}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {t("products_previous")}
          </Button>
          <span>
            {t("products_page")
              .replace("{page}", String(pagination.page))
              .replace("{pages}", String(pagination.pages))}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pagination.pages}
            onClick={() => setPage((p) => p + 1)}
          >
            {t("products_next")}
          </Button>
        </div>
      )}
    </div>
  );
}
