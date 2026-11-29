import { z } from "zod";

import {
  cashQuery,
  catalogQuery,
  category,
  customer,
  customerQuery,
  id,
  invoice,
  invoiceQuery,
  order,
  page,
  product,
  productQuery,
  purchase,
  purchaseQuery,
  qr,
  transactionQuery,
  transfer,
  transferQuery,
} from "./schemas.js";

export interface Endpoint {
  description: string;
  method: "DELETE" | "GET" | "POST" | "PUT";
  name: string;
  path: string;
  schema: z.ZodObject;
}

export const endpoints: Endpoint[] = [];
function add(
  name: string,
  description: string,
  path: string,
  shape: z.ZodRawShape = {},
  method: Endpoint["method"] = "GET",
) {
  endpoints.push({
    description,
    method,
    name: `kiotviet_${name}`,
    path,
    schema: z.strictObject(shape),
  });
}

add(
  "list_products",
  "Find products by name/code/category, with optional inventory, serials and batch expiry. Returns one page; currentItem is a record offset.",
  "/products",
  productQuery,
);
add(
  "get_product",
  "Read one product by its KiotViet ID, including returned variants, units and inventory.",
  "/products/{id}",
  { id },
);
add(
  "get_product_by_code",
  "Read a product by its exact business code, not its name or ID.",
  "/products/code/{code}",
  { code: z.string().min(1) },
);
add(
  "list_inventory",
  "Read stock across branches. Distinguish onHand, reserved and available; do not infer availability from product price.",
  "/productOnHands",
  {
    ...page,
    branchIds: z.array(id).optional(),
    lastModifiedFrom: z.string().optional(),
  },
);
add(
  "list_product_attributes",
  "Read product attribute names and values used by variants.",
  "/attributes/allwithdistinctvalue",
);
add(
  "list_categories",
  "Read product categories, optionally as a hierarchy.",
  "/categories",
  { ...catalogQuery, hierachicalData: z.boolean().optional() },
);
add(
  "get_category",
  "Read one product category by categoryId.",
  "/categories/{id}",
  { id },
);
add(
  "list_customers",
  "Find customers by name, exact code or phone; optionally include totals and customer groups.",
  "/customers",
  customerQuery,
);
add(
  "get_customer",
  "Read one customer and their returned debt, contact and group information.",
  "/customers/{id}",
  { id },
);
add(
  "get_customer_by_code",
  "Read one customer by exact customer code.",
  "/customers/code/{code}",
  { code: z.string().min(1) },
);
add(
  "list_customer_groups",
  "Read customer groups before assigning groupIds.",
  "/customers/group",
  catalogQuery,
);
add(
  "list_orders",
  "Read sales reservations/orders, not completed sales revenue. Use returned statusValue and read details before changing an order.",
  "/orders",
  { ...transactionQuery, includeOrderDelivery: z.boolean().optional() },
);
add(
  "get_order",
  "Read one sales order including lines, payments and delivery.",
  "/orders/{id}",
  { id },
);
add(
  "get_order_by_code",
  "Read one sales order by exact order code.",
  "/orders/code/{code}",
  { code: z.string().min(1) },
);
add(
  "list_invoices",
  "Read sales invoices by transaction date, branch/customer/status. For revenue, paginate the whole period and account for cancelled invoices, returns and discounts; totalPayment is money received, not revenue.",
  "/invoices",
  invoiceQuery,
);
add(
  "get_invoice",
  "Read one sales invoice with product lines and payment details.",
  "/invoices/{id}",
  { id },
);
add(
  "get_invoice_by_code",
  "Read one sales invoice by exact invoice code.",
  "/invoices/code/{code}",
  { code: z.string().min(1) },
);
add(
  "list_branches",
  "Read available branches and IDs before filtering stock or creating transactions. This tool does not create or change branches.",
  "/branches",
  { ...catalogQuery, includeRemoveIds: z.boolean().optional() },
);
add(
  "list_users",
  "Read store users and IDs for soldById and related transaction fields; does not grant user permissions.",
  "/users",
  catalogQuery,
);
add(
  "list_bank_accounts",
  "Read bank accounts available to the store; use their IDs for Card/Transfer payments.",
  "/bankaccounts",
  { ...page, branchId: id.optional() },
);
add(
  "list_surcharges",
  "Read configured surcharges before applying them to a sale.",
  "/surchages",
  { ...catalogQuery, branchId: id.optional() },
);
add(
  "list_cashflow",
  "Read receipts/payments by date, branch and partner. Cash movement is not equivalent to sales revenue.",
  "/cashflow",
  cashQuery,
);
add(
  "list_purchase_orders",
  "Read goods receipt/purchase documents, distinct from supplier purchase reservations.",
  "/purchaseorders",
  purchaseQuery,
);
add(
  "get_purchase_order",
  "Read a goods receipt/purchase document by ID.",
  "/purchaseorders/{id}",
  { id },
);
add(
  "list_transfers",
  "Read inter-branch transfers and their received/transferred states.",
  "/transfers",
  transferQuery,
);
add(
  "get_transfer",
  "Read one inter-branch transfer and its product quantities.",
  "/transfers/{id}",
  { id },
);
add(
  "list_pricebooks",
  "Read price books and applicability to branches, users and customer groups.",
  "/pricebooks",
  {
    ...catalogQuery,
    includePriceBookBranch: z.boolean().optional(),
    includePriceBookCustomerGroups: z.boolean().optional(),
    includePriceBookUsers: z.boolean().optional(),
  },
);
add(
  "get_pricebook",
  "Read product prices in one price book, with pagination.",
  "/pricebooks/{id}",
  {
    ...page,
    id,
    includeBasePrice: z.boolean().optional(),
    productIds: z.array(id).optional(),
  },
);
add(
  "list_sales_channels",
  "Read sales channels used by transactions.",
  "/salechannel",
  page,
);
add(
  "list_returns",
  "Read customer return documents. Include these when calculating net sales; do not treat a return as a new sale.",
  "/returns",
  {
    ...transactionQuery,
    fromReturnDate: z.string().optional(),
    toReturnDate: z.string().optional(),
  },
);
add("get_return", "Read one customer return document by ID.", "/returns/{id}", {
  id,
});
add(
  "get_return_by_code",
  "Read one customer return document by exact code.",
  "/returns/code/{code}",
  { code: z.string().min(1) },
);
add(
  "list_supplier_orders",
  "Read purchase reservations placed with suppliers, distinct from purchaseorders goods receipts.",
  "/ordersuppliers",
  {
    ...catalogQuery,
    branchIds: z.array(id).optional(),
    status: z.array(z.number().int()).optional(),
    supplierIds: z.array(id).optional(),
  },
);
add(
  "get_supplier_order",
  "Read one supplier purchase reservation.",
  "/ordersuppliers/{id}",
  { id },
);
add(
  "list_locations",
  "Read configured geographic locations for addresses.",
  "/locations",
  { ...page, parentId: id.optional() },
);
add(
  "get_settings",
  "Read store settings, including applicable sales and tax configuration. This does not modify settings.",
  "/settings",
);
add(
  "list_voucher_campaigns",
  "Read voucher issuance campaigns before selecting a voucher.",
  "/vouchercampaign",
  { ...page, id: id.optional() },
);
add(
  "list_vouchers",
  "Read vouchers in an issuance campaign or by code; distinguish voucher value from actual redeemed payments.",
  "/voucher",
  { ...page, campaignId: id.optional(), code: z.string().optional() },
);
add(
  "list_trademarks",
  "Read product brands/trademarks.",
  "/trademark",
  catalogQuery,
);
add(
  "list_suppliers",
  "Find suppliers by code or name. Public API tools here only read supplier records.",
  "/suppliers",
  {
    ...catalogQuery,
    code: z.string().optional(),
    includeTotal: z.boolean().optional(),
    name: z.string().optional(),
  },
);
add(
  "get_supplier",
  "Read a supplier by ID, including returned debt information.",
  "/suppliers/{id}",
  { id },
);
add(
  "get_supplier_by_code",
  "Read a supplier by exact supplier code.",
  "/suppliers/code/{code}",
  { code: z.string().min(1) },
);
add(
  "list_taxes",
  "Read currently supported taxes. Select taxes matching this store's tax method instead of guessing IDs.",
  "/tax/detail",
);
add(
  "list_webhooks",
  "Inspect existing webhook registrations. This plugin does not host a webhook receiver.",
  "/webhooks",
  page,
);
add(
  "get_webhook",
  "Read one webhook registration; does not register a receiver.",
  "/webhooks/{id}",
  { id },
);
add(
  "list_qr_accounts",
  "Read payment QR receiving accounts and KFin registration. Choose an applicable account/branch before generating QR.",
  "/qr-payment/accounts",
  { branchId: id.optional(), isRegisterQrNoti: z.boolean().optional() },
);
add(
  "get_qr_status",
  "Read received payment notifications for one QR. This is not a direct bank query; report PENDING/PARTIAL/PAID as returned.",
  "/qr-payment/status",
  { qrId: id },
);

for (const [name, path, schema] of [
  ["product", "/products", product],
  ["customer", "/customers", customer],
  ["order", "/orders", order],
  ["invoice", "/invoices", invoice],
  ["purchase_order", "/purchaseorders", purchase],
  ["transfer", "/transfers", transfer],
] as const) {
  const partial: z.ZodObject = schema.partial();
  const changes =
    name === "transfer"
      ? partial.extend({ isDraft: z.boolean().optional() })
      : partial;
  add(
    `create_${name}`,
    `Create one ${name.replaceAll("_", " ")} in the connected store. Resolve referenced IDs and read current data first. This changes live business data; after an ambiguous failure, reconcile before creating again.`,
    path,
    { data: schema },
    "POST",
  );
  add(
    `update_${name}`,
    `Update an existing ${name.replaceAll("_", " ")}. Read its current record first; provide only intended changes. Line arrays can replace existing lines, so preserve required lines. Advanced documented API fields may be included in data.`,
    `${path}/{id}`,
    {
      data: changes.refine(
        (value) => Object.keys(value).length > 0,
        "Provide at least one change",
      ),
      id,
    },
    "PUT",
  );
}
add(
  "update_category",
  "Rename or move a product category. Read it first; parentId=null makes it a root category.",
  "/categories/{id}",
  {
    data: category
      .partial()
      .refine((value) => Object.keys(value).length > 0, "Provide a change"),
    id,
  },
  "PUT",
);
for (const [name, path] of [
  ["product", "/products/{id}"],
  ["customer", "/customers/{id}"],
  ["category", "/categories/{id}"],
  ["transfer", "/transfers/{id}"],
] as const) {
  add(
    `delete_${name}`,
    `Delete this ${name} by ID. Read and verify the exact record and the user's deletion intent before calling. Business constraints may reject deletion.`,
    path,
    { id },
    "DELETE",
  );
}
add(
  "delete_order",
  "Delete a sales order. IsVoidPayment explicitly controls whether attached payments are cancelled.",
  "/orders/{id}",
  { id, IsVoidPayment: z.boolean() },
  "DELETE",
);
add(
  "delete_invoice",
  "Delete an invoice. Explicitly choose whether to cancel its attached payments; this changes sales and accounting records.",
  "/invoices",
  { id, isVoidPayment: z.boolean() },
  "DELETE",
);
add(
  "delete_purchase_order",
  "Delete a goods receipt/purchase document. Explicitly choose whether to cancel attached payments.",
  "/purchaseorders",
  { id, IsVoidPayment: z.boolean() },
  "DELETE",
);
add(
  "create_invoice_payment",
  "Record money actually received against an existing invoice. Read its outstanding debt and bank account before posting. This is a financial write, not a payment request to the customer.",
  "/payments",
  {
    data: z.strictObject({
      accountId: id.optional(),
      amount: z.number().positive(),
      invoiceId: id,
      method: z.enum(["Cash", "Card", "Transfer"]),
    }),
  },
  "POST",
);
add(
  "generate_payment_qr",
  "Generate payment QR for an exact amount and receiving account. Each call can create a new QR even with the same orderCode. Generating a QR does not prove payment; use get_qr_status afterward.",
  "/qr-payment/generate",
  { data: qr },
  "POST",
);
add(
  "update_einvoice_info",
  "Update external e-invoice publication metadata on existing KiotViet invoices. This does not issue an e-invoice or publish it to the tax authority.",
  "/einvoices/info",
  {
    data: z.strictObject({
      data: z
        .array(
          z.strictObject({
            invoiceId: id,
            invoiceNumber: z.string().optional(),
            invoiceRefId: z.uuid(),
            partner: z.number().int().min(0).max(4),
            partnerTransactionCode: z.string().optional(),
            publishDate: z.string().optional(),
            serial: z.string().optional(),
            status: z.number().int().min(0).max(7),
            type: z.union([z.literal(0), z.literal(1)]),
          }),
        )
        .min(1),
    }),
  },
  "PUT",
);
