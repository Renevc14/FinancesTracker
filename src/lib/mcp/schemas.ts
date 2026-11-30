import { z } from "zod";

export const mcpCurrencySchema = z
  .enum(["USD", "BOB", "EUR"])
  .optional()
  .describe("Display currency. Default USD, same as the dashboard.");
