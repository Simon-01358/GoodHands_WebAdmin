import "server-only";
import { readServerEnv } from "./config";

export const serverEnv = readServerEnv(process.env);
