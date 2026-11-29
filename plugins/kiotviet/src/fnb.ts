import { z } from "zod";

import type { Endpoint } from "./catalog.js";

import {
  catalogQuery,
  customer,
  customerQuery,
  id,
  invoiceQuery,
} from "./schemas.js";

// FnB Public API is a separate contract, not Retail with another base URL.
export const fnbEndpoints: Endpoint[] = [];
function add(
  name: string,
  description: string,
  path: string,
  shape: z.ZodRawShape = {},
  method: Endpoint["method"] = "GET",
) {
  fnbEndpoints.push({
    description,
    method,
    name: `kiotviet_${name}`,
    path,
    schema: z.strictObject(shape),
  });
}
add(
  "list_categories",
  "Read FnB menu categories, optionally as a hierarchy.",
  "/categories",
  { ...catalogQuery, hierachicalData: z.boolean().optional() },
);
add("get_category", "Read a FnB category by ID.", "/categories/{id}", { id });
add(
  "list_products",
  "Read FnB menu items, toppings, recipes and units with optional inventory/price books. The documented list has no name filter: paginate and inspect returned names to find a dish.",
  "/products",
  {
    ...catalogQuery,
    categoryId: id.optional(),
    IncludeBatchExpires: z.boolean().optional(),
    includeInventory: z.boolean().optional(),
    includePricebook: z.boolean().optional(),
    includeRemoveIds: z.boolean().optional(),
    masterUnitId: id.optional(),
  },
);
add(
  "get_product",
  "Read a FnB menu item by ID, including returned toppings, formulas and units.",
  "/products/{id}",
  { id },
);
add(
  "list_customers",
  "Find FnB customers by name, phone or customer code.",
  "/customers",
  z
    .object(customerQuery)
    .omit({ birthDate: true, groupId: true, includeCustomerGroup: true })
    .extend({ includeRemoveIds: z.boolean().optional() }).shape,
);
add("get_customer", "Read one FnB customer by ID.", "/customers/{id}", { id });
add(
  "get_customer_by_code",
  "Read one FnB customer by exact customer code.",
  "/customers/code/{code}",
  { code: z.string().min(1) },
);
const fnbCustomer = customer
  .omit({ branchId: true, comments: true, groupIds: true })
  .extend({ comment: z.string().optional() });
add(
  "create_customer",
  "Create a customer in the connected FnB store. Search by phone/code first to avoid duplicates.",
  "/customers",
  { data: fnbCustomer },
  "POST",
);
add(
  "update_customer",
  "Update a FnB customer after reading their current record. Supply only intended changes.",
  "/customers/{id}",
  {
    data: fnbCustomer
      .partial()
      .refine((value) => Object.keys(value).length > 0, "Provide a change"),
    id,
  },
  "PUT",
);
add(
  "delete_customer",
  "Delete a FnB customer by ID only after verifying the exact customer and deletion intent.",
  "/customers/{id}",
  { id },
  "DELETE",
);
add(
  "list_branches",
  "Read FnB branches and IDs before creating an order or filtering invoices.",
  "/branches",
);
add(
  "list_invoices",
  "Read FnB sales invoices by transaction date, branch and status. Paginate the requested period; distinguish revenue from totalPayment received.",
  "/invoices",
  z.object(invoiceQuery).omit({ IncludeSaleChannel: true }).shape,
);
add(
  "get_invoice",
  "Read one FnB invoice by ID; this Public API tool does not create or modify invoices.",
  "/invoices/{id}",
  { id },
);
add(
  "get_invoice_by_code",
  "Read one FnB invoice by exact invoice code.",
  "/invoices/code/{code}",
  { code: z.string().min(1) },
);
add(
  "create_order",
  "Create a FnB order using /orders/create. Returns an order UUID: read get_order_by_uuid to confirm its eventual status. A returned UUID alone does not prove the order is completed or paid. After an ambiguous timeout reconcile instead of creating again.",
  "/orders/create",
  {
    data: z.looseObject({
      branchId: id,
      customerId: id,
      deliveryDetail: z
        .looseObject({
          address: z.string(),
          contactNumber: z.string(),
          expectedDelivery: z.string().optional(),
          locationName: z.string().optional(),
          partnerDelivery: z
            .strictObject({ code: z.string(), name: z.string() })
            .optional(),
          price: z.number().nonnegative().optional(),
          receiver: z.string(),
          status: z.number().int().optional(),
          wardName: z.string().optional(),
        })
        .optional(),
      orderDetails: z
        .array(
          z.looseObject({
            note: z.string().optional(),
            price: z.number().nonnegative(),
            productId: id,
            quantity: z.number().positive(),
            rank: z.number().int().optional(),
          }),
        )
        .min(1),
    }),
  },
  "POST",
);
add(
  "get_order_by_uuid",
  "Read the FnB order submitted with create_order, using its returned UUID. A missing/pending record may require checking again; do not recreate the order to poll status.",
  "/orders/uuid/{uuid}",
  { uuid: z.uuid() },
);
