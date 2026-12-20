import { z } from "zod";

export const walletSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["bank", "cash", "credit_card", "savings", "street_gold", "usd"]),
  currency: z.enum(["VND", "USD", "CHI"]),
  initialBalance: z.number(),
  costBasisVnd: z.number().optional(),
});

export const transactionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["expense", "income", "transfer", "savings_deposit", "asset_trade"]),
  amount: z.number().positive(),
  vndAmount: z.number().nonnegative(),
  walletId: z.string().min(1),
  targetWalletId: z.string().optional(),
  category: z
    .enum(["Food & Dining", "Housing & Bills", "Transport", "Shopping", "Health", "Other"])
    .optional(),
  note: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  createdAt: z.number(),
});

export const savingsGoalSchema = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  nameVi: z.string().min(1),
  saved: z.number().nonnegative(),
  target: z.number().positive(),
  unit: z.enum(["VND", "CHI"]),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  createdAt: z.number(),
});

export const cardEmailRecordSchema = z.object({
  id: z.string().min(1),
  bank: z.enum(["Cake", "VPBank"]),
  cardLabel: z.string().min(1),
  dateTime: z.string(),
  dateIso: z.string(),
  merchant: z.string().min(1),
  category: z.enum(["Food & Dining", "Housing & Bills", "Transport", "Shopping", "Health", "Other"]),
  channel: z.enum(["ECOM", "POS", "Credit"]),
  amount: z.number().positive(),
  kind: z.enum(["spend", "refund", "cancelled"]).optional().default("spend"),
  messageId: z.string().optional(),
  logged: z.boolean(),
});

export const backupPayloadSchema = z.object({
  version: z.literal(1),
  exportedAt: z.number(),
  wallets: z.array(walletSchema),
  transactions: z.array(transactionSchema),
  savingsGoals: z.array(savingsGoalSchema),
  cardRecords: z.array(cardEmailRecordSchema).optional().default([]),
});

export type BackupPayload = z.infer<typeof backupPayloadSchema>;
