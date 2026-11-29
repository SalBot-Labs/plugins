import { z } from "zod";

export const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const text = z.string().min(1);
const money = z.number().nonnegative();
const date = text.describe(
  "ISO 8601 date/time; use +07:00 for Vietnam when a timezone is needed.",
);
export const page = {
  currentItem: z
    .number()
    .int()
    .nonnegative()
    .default(0)
    .describe("Zero-based record offset, not page number."),
  pageSize: z.number().int().min(1).max(100).default(20),
};
const sort = {
  orderBy: text.optional(),
  orderDirection: z.enum(["ASC", "DESC"]).optional(),
};
const modified = { lastModifiedFrom: date.optional() };
export const catalogQuery = { ...page, ...sort, ...modified };
export const productQuery = {
  ...catalogQuery,
  branchIds: z.array(id).optional(),
  categoryId: id.optional(),
  code: text.optional(),
  includeBatchExpires: z.boolean().optional(),
  includeInventory: z.boolean().optional(),
  includePricebook: z.boolean().optional(),
  includeQuantity: z.boolean().optional(),
  includeSerials: z.boolean().optional(),
  isActive: z.boolean().optional(),
  name: text.optional(),
  productType: z.number().int().optional(),
};
export const customerQuery = {
  ...catalogQuery,
  birthDate: date.optional(),
  code: text.optional(),
  contactNumber: text.optional(),
  groupId: id.optional(),
  includeCustomerGroup: z.boolean().optional(),
  includeTotal: z.boolean().optional(),
  name: text.optional(),
};
export const transactionQuery = {
  ...catalogQuery,
  branchIds: z.array(id).optional(),
  createdDate: date.optional(),
  customerCode: text.optional(),
  customerIds: z.array(id).optional(),
  includePayment: z.boolean().optional(),
  status: z
    .array(z.number().int())
    .optional()
    .describe(
      "Use the status values returned by this resource; order and invoice statuses differ.",
    ),
  toDate: date
    .optional()
    .describe(
      "Modified-to time; for invoice revenue use fromPurchaseDate/toPurchaseDate instead.",
    ),
};
export const invoiceQuery = {
  ...transactionQuery,
  fromPurchaseDate: date.optional(),
  includeInvoiceDelivery: z.boolean().optional(),
  IncludeSaleChannel: z.boolean().optional(),
  orderId: id.optional(),
  toPurchaseDate: date.optional(),
};
export const purchaseQuery = {
  ...catalogQuery,
  branchIds: z.array(id).optional(),
  fromPurchaseDate: date.optional(),
  includePayment: z.boolean().optional(),
  status: z.array(z.number().int()).optional(),
  supplierCode: text.optional(),
  supplierIds: z.array(id).optional(),
  toPurchaseDate: date.optional(),
};
export const transferQuery = {
  ...page,
  fromBranchIds: z.array(id).optional(),
  fromReceivedDate: date.optional(),
  fromTransferDate: date.optional(),
  status: z.array(z.number().int()).optional(),
  toBranchIds: z.array(id).optional(),
  toReceivedDate: date.optional(),
  toTransferDate: date.optional(),
};
export const cashQuery = {
  ...page,
  accountId: id.optional(),
  branchIds: z.array(id).optional(),
  code: z.array(text).optional(),
  endDate: date.optional(),
  isReceipt: z.boolean().optional(),
  method: z.array(text).optional(),
  partnerName: text.optional(),
  partnerType: text.optional(),
  startDate: date.optional(),
  status: z.number().int().optional(),
};
export const customer = z.looseObject({
  address: text.optional(),
  birthDate: date.optional(),
  branchId: id.optional(),
  code: text.optional(),
  comments: text.optional(),
  contactNumber: text.optional(),
  email: z.email().optional(),
  gender: z.boolean().optional(),
  groupIds: z.array(id).optional(),
  locationName: text.optional(),
  name: text,
  organization: text.optional(),
  taxCode: text.optional(),
  wardName: text.optional(),
});
export const product = z.looseObject({
  allowsSale: z.boolean().optional(),
  attributes: z
    .array(z.strictObject({ attributeName: text, attributeValue: text }))
    .optional(),
  barCode: text.max(16).optional(),
  basePrice: money.optional(),
  categoryId: id.optional(),
  code: text.optional(),
  conversionValue: z.number().positive().optional(),
  description: text.optional(),
  fullName: text.optional(),
  hasVariants: z.boolean().optional(),
  images: z.array(z.url()).optional(),
  inventories: z
    .array(
      z.looseObject({
        branchId: id,
        cost: money.optional(),
        onHand: z.number().optional(),
      }),
    )
    .optional(),
  isActive: z.boolean().optional(),
  isProductSerial: z.boolean().optional(),
  isRewardPoint: z.boolean().optional(),
  masterProductId: id.optional(),
  masterUnitId: id.nullable().optional(),
  name: text,
  price: money.optional(),
  priceAfterTax: money.optional(),
  productTaxs: z.array(z.strictObject({ taxId: id })).optional(),
  purchaseTax: z.strictObject({ taxId: id }).optional(),
  tradeMarkId: id.optional(),
  type: z.number().int().optional(),
  unit: text.optional(),
  weight: z.number().nonnegative().optional(),
});
const tax = z.looseObject({
  detailTax: money.optional(),
  isApplyTaxReduction: z.boolean().optional(),
  taxId: id,
});
const line = {
  discount: money.optional(),
  discountRatio: z.number().min(0).max(100).optional(),
  note: text.optional(),
  price: money,
  productCode: text,
  productId: id,
  productName: text,
  quantity: z.number().positive(),
};
const sale = {
  accountId: id.optional(),
  branchId: id,
  customer: customer
    .omit({ comments: true })
    .extend({ comment: text.optional() })
    .optional(),
  customerId: id.optional(),
  description: text.optional(),
  discount: money.optional(),
  isApplyTaxReduction: z.boolean().optional(),
  isApplyVoucher: z.boolean().optional(),
  method: z.enum(["Cash", "Card", "Transfer"]).optional(),
  purchaseDate: date.optional(),
  saleChannelId: id.optional(),
  soldById: id.optional(),
  totalPayment: money
    .optional()
    .describe(
      "Actual amount received, not the invoice total. Zero means unpaid.",
    ),
  totalTax: money.optional(),
  usingCod: z.boolean().optional(),
};
export const order = z.looseObject({
  ...sale,
  cashierId: id.optional(),
  makeInvoice: z
    .boolean()
    .optional()
    .describe("Also creates an invoice; use only when explicitly needed."),
  orderDelivery: z
    .looseObject({ address: text, contactNumber: text, receiver: text })
    .optional(),
  orderDetails: z
    .array(
      z.looseObject({
        ...line,
        isMaster: z.boolean().optional(),
        orderDetailTaxs: z.array(tax).optional(),
      }),
    )
    .min(1),
});
export const invoice = z.looseObject({
  ...sale,
  deliveryDetail: z
    .looseObject({
      address: text,
      contactNumber: text,
      receiver: text,
      status: z.number().int(),
    })
    .optional(),
  invoiceDetails: z
    .array(
      z.looseObject({
        ...line,
        invoiceDetailTaxs: z.array(tax).optional(),
        serialNumbers: text.optional(),
      }),
    )
    .min(1),
  orderId: id.optional(),
  totalPayment: money,
});
export const purchase = z.looseObject({
  accountId: id.optional(),
  branchId: id,
  description: text.optional(),
  discount: money.optional(),
  discountRatio: z.number().min(0).max(100).optional(),
  isApplyPurchaseTax: z.boolean().optional(),
  isDraft: z.number().int().optional(),
  paidAmount: money.describe(
    "Amount actually paid to the supplier, not the purchase total.",
  ),
  paymentMethod: z.enum(["Cash", "Card", "Transfer"]).optional(),
  purchaseDate: date.optional(),
  purchaseOrderDetails: z
    .array(
      z.looseObject({
        description: text.optional(),
        discount: money.optional(),
        discountRatio: z.number().min(0).max(100).optional(),
        price: money,
        productCode: text,
        productTax: z.strictObject({ productId: id, taxId: id }).optional(),
        quantity: z.number().positive(),
      }),
    )
    .min(1),
  supplier: z.looseObject({
    address: text.optional(),
    code: text,
    comment: text.optional(),
    contactNumber: text.optional(),
    email: z.email().optional(),
    name: text,
  }),
});
export const transfer = z.looseObject({
  code: text.optional(),
  description: text.optional(),
  fromBranchId: id,
  isDraft: z
    .number()
    .int()
    .optional()
    .describe(
      "Integer flag documented by POST /transfers; the update endpoint uses a boolean.",
    ),
  status: z.number().int().optional(),
  toBranchId: id,
  transferDetails: z
    .array(
      z.looseObject({
        price: money,
        productCode: text,
        productId: id,
        recivedQuantity: z
          .number()
          .nonnegative()
          .optional()
          .describe("Public API spells this field recivedQuantity."),
        sendQuantity: z.number().positive(),
      }),
    )
    .min(1),
});
export const category = z.strictObject({
  categoryName: text.max(125),
  parentId: id.nullable().optional(),
});
export const qr = z.strictObject({
  accountNumber: text,
  amount: z.number().positive().max(10_000_000_000),
  bankCode: text,
  branchId: id,
  description: text.optional(),
  documentId: id.optional(),
  orderCode: text.describe(
    "Unique reference for this collection. Repeating it may create another QR; reconcile before retrying.",
  ),
  qrType: z
    .union([z.literal(1), z.literal(2)])
    .describe("1: invoice payment; 2: debt payment."),
});
