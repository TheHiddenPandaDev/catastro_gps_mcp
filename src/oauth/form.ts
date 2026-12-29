import type { IncomingMessage } from "node:http";
import { InvalidRequestError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { readBody } from "../http-io.js";

export const MAX_FORM_BYTES = 64 * 1024;

export class Form {
  constructor(private readonly params: URLSearchParams) {}

  optional(name: string): string | undefined {
    const values = this.params.getAll(name);
    if (values.length > 1) throw new InvalidRequestError(`${name} is repeated`);
    return values[0] || undefined;
  }

  required(name: string): string {
    const value = this.optional(name);
    if (value === undefined) throw new InvalidRequestError(`${name} is required`);
    return value;
  }
}

export async function readText(req: IncomingMessage): Promise<string> {
  try {
    return await readBody(req, MAX_FORM_BYTES);
  } catch {
    throw new InvalidRequestError("The request body could not be read");
  }
}

export async function readForm(req: IncomingMessage): Promise<Form> {
  return new Form(new URLSearchParams(await readText(req)));
}
