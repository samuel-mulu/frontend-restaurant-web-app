import { formatDateLocal } from "@/lib/date-utils";
import { Product, ProductMovement, ProductMovementType } from "@/lib/types";
import { createApiEndpoints } from "@/stores/baseApi";
import { v4 as uuidv4 } from "uuid";

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface CreateProductInput {
  name: string;
  description?: string;
  note?: string;
  unit?: string;
  quantity: number;
  lowStockThreshold?: number;
}

export interface UpdateProductInput {
  name?: string;
  description?: string;
  note?: string;
  unit?: string;
  quantity?: number;
  lowStockThreshold?: number;
  /** Reason for a stock change (saved in the history, not on the product) */
  adjustNote?: string;
}

export interface ProductLine {
  productId: string;
  qty: number;
}

export interface RecordProductReturnInput {
  productId: string;
  qty: number;
  waiterId: string;
  orderId?: string;
  note?: string;
}

export interface ProductMovementsQuery {
  type?: ProductMovementType | string;
  productId?: string;
  waiterId?: string;
  orderId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface ProductMovementsResult {
  data: ProductMovement[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export interface ProductUsageRow {
  used: number;
  returned: number;
  net: number;
}

export interface ProductSummary {
  byProduct: Array<
    ProductUsageRow & { productId: string; productName: string; unit?: string }
  >;
  byWaiter: Array<ProductUsageRow & { waiterId: string; waiterName?: string }>;
}

/** Raw document shapes as returned by the backend (Mongo `_id`, refs may be ids or objects). */
type RawRef = string | { _id?: string; id?: string } | null | undefined;

interface RawProduct {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  note?: string;
  unit?: string;
  quantity?: number;
  lowStockThreshold?: number;
  isLowStock?: boolean;
  updatedAt?: string;
}

interface RawMovement {
  _id?: string;
  id?: string;
  productId: RawRef;
  productName: string;
  unit?: string;
  type: ProductMovementType;
  qty: number;
  delta: number;
  balanceAfter: number;
  orderId?: RawRef;
  orderNumber?: string;
  waiterId?: RawRef;
  waiterName?: string;
  performedByName?: string;
  note?: string;
  createdAt: string;
}

const idOf = (v: RawRef): string => {
  if (!v) return "";
  if (typeof v === "string") return v;
  return v.id || v._id || "";
};

function transformProduct(p: RawProduct): Product {
  const quantity = Number(p.quantity ?? 0);
  const lowStockThreshold = Number(p.lowStockThreshold ?? 0);
  return {
    id: idOf(p),
    name: p.name,
    description: p.description,
    note: p.note,
    unit: p.unit || "pcs",
    quantity,
    lowStockThreshold,
    isLowStock:
      p.isLowStock !== undefined ? Boolean(p.isLowStock) : quantity <= lowStockThreshold,
    updatedAt: formatDateLocal(p.updatedAt ? new Date(p.updatedAt) : new Date()),
  };
}

function transformMovement(m: RawMovement): ProductMovement {
  return {
    id: idOf(m),
    productId: idOf(m.productId),
    productName: m.productName,
    unit: m.unit,
    type: m.type,
    qty: m.qty,
    delta: m.delta,
    balanceAfter: m.balanceAfter,
    orderId: m.orderId ? idOf(m.orderId) : undefined,
    orderNumber: m.orderNumber,
    waiterId: m.waiterId ? idOf(m.waiterId) : undefined,
    waiterName: m.waiterName,
    performedByName: m.performedByName,
    note: m.note,
    createdAt: m.createdAt,
  };
}

const unwrapList = <T,>(response: ApiResponse<T[]> | T[]): T[] =>
  Array.isArray(response) ? response : response?.data || [];

/** Everything that changes product stock or history. */
const PRODUCT_CHANGE_TAGS = [
  { type: "Product" as const, id: "LIST" },
  { type: "Product" as const, id: "MOVEMENTS" },
  { type: "Product" as const, id: "SUMMARY" },
];

export const productsApi = createApiEndpoints({
  endpoints: (build) => ({
    listProducts: build.query<Product[], { lowStock?: boolean } | void>({
      query: (params) => ({
        url: `/products${params?.lowStock ? "?lowStock=true" : ""}`,
        method: "GET",
      }),
      keepUnusedDataFor: 300,
      transformResponse: (response: ApiResponse<RawProduct[]> | RawProduct[]) =>
        unwrapList(response).map(transformProduct),
      providesTags: (result?: Product[]) =>
        result
          ? [
              ...result.map((p) => ({ type: "Product" as const, id: p.id })),
              { type: "Product" as const, id: "LIST" },
            ]
          : [{ type: "Product" as const, id: "LIST" }],
    }),

    createProduct: build.mutation<Product, CreateProductInput>({
      query: (body) => ({
        url: "/products",
        method: "POST",
        body: { ...body, clientId: uuidv4() },
      }),
      transformResponse: (response: ApiResponse<RawProduct>) => transformProduct(response.data),
      invalidatesTags: PRODUCT_CHANGE_TAGS,
    }),

    updateProduct: build.mutation<Product, { id: string; data: UpdateProductInput }>({
      query: ({ id, data }) => ({
        url: `/products/${id}`,
        method: "PATCH",
        body: data,
      }),
      transformResponse: (response: ApiResponse<RawProduct>) => transformProduct(response.data),
      invalidatesTags: (_r: unknown, _e: unknown, { id }: { id: string }) => [
        { type: "Product" as const, id },
        ...PRODUCT_CHANGE_TAGS,
      ],
    }),

    deleteProduct: build.mutation<void, string>({
      query: (id) => ({ url: `/products/${id}`, method: "DELETE" }),
      invalidatesTags: (_r: unknown, _e: unknown, id: string) => [
        { type: "Product" as const, id },
        ...PRODUCT_CHANGE_TAGS,
      ],
    }),

    recordProductReturn: build.mutation<unknown, RecordProductReturnInput>({
      query: (body) => ({ url: "/products/returns", method: "POST", body }),
      invalidatesTags: PRODUCT_CHANGE_TAGS,
    }),

    addProductsToOrder: build.mutation<unknown, { orderId: string; items: ProductLine[] }>({
      query: (body) => ({ url: "/products/usage", method: "POST", body }),
      invalidatesTags: PRODUCT_CHANGE_TAGS,
    }),

    listProductMovements: build.query<ProductMovementsResult, ProductMovementsQuery>({
      query: (params) => {
        const qs = new URLSearchParams();
        Object.entries(params || {}).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== "") qs.append(k, String(v));
        });
        const s = qs.toString();
        return { url: `/products/movements${s ? `?${s}` : ""}`, method: "GET" };
      },
      transformResponse: (response: {
        data?: RawMovement[];
        pagination?: ProductMovementsResult["pagination"];
      }): ProductMovementsResult => ({
        data: (response?.data || []).map(transformMovement),
        pagination: response?.pagination || { page: 1, limit: 50, total: 0, pages: 1 },
      }),
      providesTags: [{ type: "Product" as const, id: "MOVEMENTS" }],
    }),

    getProductSummary: build.query<ProductSummary, { startDate?: string; endDate?: string } | void>({
      query: (params) => {
        const qs = new URLSearchParams();
        if (params?.startDate) qs.append("startDate", params.startDate);
        if (params?.endDate) qs.append("endDate", params.endDate);
        const s = qs.toString();
        return { url: `/products/summary${s ? `?${s}` : ""}`, method: "GET" };
      },
      transformResponse: (response: ApiResponse<ProductSummary>) =>
        response?.data || { byProduct: [], byWaiter: [] },
      providesTags: [{ type: "Product" as const, id: "SUMMARY" }],
    }),
  }),
});

export const {
  useListProductsQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useRecordProductReturnMutation,
  useAddProductsToOrderMutation,
  useListProductMovementsQuery,
  useGetProductSummaryQuery,
} = productsApi;
