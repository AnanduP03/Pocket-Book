/**
 * Builds the "Log payment" iPhone Shortcut as an unsigned file:
 *
 *   node scripts/build-shortcut.mjs https://your-app.example /tmp/log-payment.shortcut
 *   shortcuts sign --mode anyone --input /tmp/log-payment.shortcut \
 *     --output public/shortcuts/log-payment.shortcut
 *
 * iPhones only open signed files; signing sends the file to Apple. It holds
 * no token: you paste yours into the Text box at the top after adding it. An
 * import question would ask for it, but "Add Shortcut" did nothing on a real
 * iPhone with one in the file.
 *
 * Flow: screenshot → text (on the phone) → POST /api/v1/log/read → amount,
 * category and label prompts → POST /api/v1/log.
 */
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const [origin, outFile] = process.argv.slice(2);
if (!origin || !outFile || new URL(origin).origin !== origin) {
  console.error("Usage: node scripts/build-shortcut.mjs <https://app-origin> <output file>");
  process.exit(1);
}

const actions = [];
/** Add an action; returns a reference to its output. */
function add(id, params = {}, name = "") {
  const uuid = randomUUID().toUpperCase();
  actions.push({
    WFWorkflowActionIdentifier: `is.workflow.actions.${id}`,
    WFWorkflowActionParameters: { ...params, UUID: uuid, ...(name ? { CustomOutputName: name } : {}) },
  });
  return { OutputUUID: uuid, Type: "ActionOutput", OutputName: name || id };
}
const attach = (ref) => ({ Value: ref, WFSerializationType: "WFTextTokenAttachment" });
/** Text with outputs in it: text`Bearer ${token}`. */
function text(strings, ...refs) {
  let string = strings[0];
  const attachmentsByRange = {};
  refs.forEach((ref, i) => {
    attachmentsByRange[`{${string.length}, 1}`] = ref;
    string += "\uFFFC" + strings[i + 1];
  });
  return { Value: { string, attachmentsByRange }, WFSerializationType: "WFTextTokenString" };
}
const fields = (o) => ({
  Value: {
    WFDictionaryFieldValueItems: Object.entries(o).map(([k, v]) => ({
      WFItemType: 0,
      WFKey: text([k]),
      WFValue: v,
    })),
  },
  WFSerializationType: "WFDictionaryFieldValue",
});
const post = (path, body, name) =>
  add(
    "downloadurl",
    {
      WFURL: `${origin}${path}`,
      WFHTTPMethod: "POST",
      ShowHeaders: true,
      WFHTTPHeaders: fields({ Authorization: text`Bearer ${token}` }),
      WFHTTPBodyType: "Json",
      WFJSONValues: fields(body),
    },
    name,
  );
const get = (from, key, name) =>
  add("getvalueforkey", { WFInput: attach(from), WFDictionaryKey: key }, name);
/**
 * Show the server's message and stop when it refused (expired token…). Reading
 * a key that isn't there stops the Shortcut, so look at the key names first.
 */
function stopOnError(reply) {
  const keys = add(
    "getvalueforkey",
    { WFInput: attach(reply), WFGetDictionaryValueType: "All Keys" },
    "Reply keys",
  );
  const names = add("gettext", { WFTextActionText: text`${keys}` }, "Reply key names");
  const group = randomUUID().toUpperCase();
  add("conditional", {
    GroupingIdentifier: group,
    WFControlFlowMode: 0,
    WFCondition: 99, // contains
    WFConditionalActionString: "error",
    WFInput: { Type: "Variable", Variable: attach(names) },
  });
  const message = get(reply, "error.message", "Problem");
  add("alert", {
    WFAlertActionTitle: "Not logged",
    WFAlertActionMessage: text`${message}`,
    WFAlertActionCancelButtonShown: false,
  });
  add("exit");
  add("conditional", { GroupingIdentifier: group, WFControlFlowMode: 2 });
}

add("comment", { WFCommentActionText: "Replace the text in the box below with your Pocketbook token." });
const token = add("gettext", { WFTextActionText: "PASTE YOUR TOKEN HERE" }, "Token");
const shot = add("takescreenshot", {}, "Screenshot");
const words = add("extracttextfromimage", { WFImage: attach(shot) }, "Screen text");

const read = post("/api/v1/log/read", { text: text`${words}` }, "Reading");
stopOnError(read);
const question = get(read, "data.question", "Question");
const amount = get(read, "data.amount", "Amount");
const payee = get(read, "data.payee", "Payee");
const date = get(read, "data.date", "Date");
const categories = get(read, "data.categories", "Categories");

const paid = add(
  "ask",
  {
    WFAskActionPrompt: text`${question}`,
    WFInputType: "Number",
    WFAskActionAllowsDecimalNumbers: true,
    WFAskActionAllowsNegativeNumbers: false,
    WFAskActionDefaultAnswerNumber: text`${amount}`,
  },
  "Checked amount",
);
const category = add(
  "choosefromlist",
  { WFInput: attach(categories), WFChooseFromListActionPrompt: "Category" },
  "Category",
);
const label = add(
  "ask",
  { WFAskActionPrompt: "Label (optional), like coffee or lunch", WFInputType: "Text", WFAllowsMultilineText: false },
  "Label",
);

const saved = post(
  "/api/v1/log",
  {
    amount: text`${paid}`,
    category: text`${category}`,
    label: text`${label}`,
    payee: text`${payee}`,
    date: text`${date}`,
  },
  "Saved",
);
stopOnError(saved);
const done = get(saved, "data.message", "Result");
add("notification", {
  WFNotificationActionTitle: "Pocketbook",
  WFNotificationActionBody: text`${done}`,
  WFNotificationActionSound: false,
});

const workflow = {
  WFWorkflowName: "Log payment",
  WFWorkflowClientVersion: "2605.0.5",
  WFWorkflowMinimumClientVersion: 900,
  WFWorkflowMinimumClientVersionString: "900",
  WFWorkflowIcon: { WFWorkflowIconStartColor: 4274264319, WFWorkflowIconGlyphNumber: 59446 },
  WFWorkflowTypes: [],
  WFWorkflowInputContentItemClasses: [],
  WFWorkflowOutputContentItemClasses: [],
  WFWorkflowHasShortcutInputVariables: false,
  WFWorkflowImportQuestions: [],
  WFWorkflowActions: actions,
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function xml(v) {
  if (typeof v === "string") return `<string>${esc(v)}</string>`;
  if (typeof v === "number") return `<integer>${v}</integer>`;
  if (typeof v === "boolean") return v ? "<true/>" : "<false/>";
  if (Array.isArray(v)) return `<array>${v.map(xml).join("")}</array>`;
  return `<dict>${Object.entries(v).map(([k, x]) => `<key>${esc(k)}</key>${xml(x)}`).join("")}</dict>`;
}
writeFileSync(
  outFile,
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">${xml(workflow)}</plist>
`,
);
console.log(`Wrote ${outFile} (${actions.length} actions). Sign it before use; see the top of this script.`);
