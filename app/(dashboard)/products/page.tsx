"use client";

import { ProductManagement } from "@/components/features/ProductManagement";
import { LoadingState } from "@/components/shared/LoadingState";
import { useRequireAuth } from "@/hooks/useRequireAuth";

export default function ProductsPage() {
  const { isChecking, isAuthorized } = useRequireAuth({
    allowedRoles: ["owner", "cashier"],
  });

  if (isChecking || !isAuthorized) return <LoadingState />;
  return <ProductManagement />;
}
