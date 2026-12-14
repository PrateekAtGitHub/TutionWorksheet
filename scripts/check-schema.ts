/** Converts the worksheet schema to the API's structured-output format (no API call). */
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { WorksheetSchema } from "../src/lib/worksheet/schema";

const f = zodOutputFormat(WorksheetSchema) as unknown as { type: string; schema: unknown };
const s = JSON.stringify(f.schema);
console.log("format type:", f.type, "| schema bytes:", s.length);
console.log("unsupported numeric/length constraints left on wire:", /"minimum"|"maximum"|"minLength"|"maxLength"/.test(s));
console.log("closed objects (additionalProperties:false):", (s.match(/"additionalProperties":false/g) ?? []).length);
