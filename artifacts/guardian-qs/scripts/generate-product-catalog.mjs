import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(appRoot, "src/pages/Products.tsx");
const outputPath = path.join(appRoot, "public/product-catalog.json");
const allowedStatuses = new Set(["commercial", "enterprise", "free", "proposed"]);

function propertyValue(object, key, sourceFile) {
  const property = object.properties.find(
    (candidate) =>
      ts.isPropertyAssignment(candidate) &&
      candidate.name &&
      candidate.name.getText(sourceFile).replace(/^["']|["']$/g, "") === key,
  );
  return property?.initializer;
}

function literalString(node, field, sourceFile) {
  if (!node || !ts.isStringLiteral(node)) {
    throw new Error(`PRODUCTS entry requires a literal string for "${field}".`);
  }
  return node.text;
}

function propertyString(object, key, sourceFile) {
  return literalString(propertyValue(object, key, sourceFile), key, sourceFile);
}

function literalSpecList(node, sourceFile, productId) {
  if (!node || !ts.isArrayLiteralExpression(node)) {
    throw new Error(`PRODUCTS entry "${productId}" requires a literal specs array.`);
  }

  return node.elements.map((spec, index) => {
    if (!ts.isObjectLiteralExpression(spec)) {
      throw new Error(`PRODUCTS entry "${productId}" has a non-object spec at index ${index}.`);
    }

    return {
      label: literalString(propertyValue(spec, "label", sourceFile), `specs[${index}].label`, sourceFile),
      value: literalString(propertyValue(spec, "value", sourceFile), `specs[${index}].value`, sourceFile),
    };
  });
}

function literalBulletList(node, sourceFile, productId) {
  if (!node) return [];
  if (!ts.isArrayLiteralExpression(node)) {
    throw new Error(`PRODUCTS entry "${productId}" requires a literal bullets array.`);
  }
  return node.elements.map((bullet, index) =>
    literalString(bullet, `bullets[${index}]`, sourceFile),
  );
}

function findProductsArray(sourceFile) {
  const declarations = sourceFile.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .filter((declaration) => ts.isIdentifier(declaration.name) && declaration.name.text === "PRODUCTS");

  if (declarations.length !== 1 || !ts.isArrayLiteralExpression(declarations[0].initializer)) {
    throw new Error("Expected exactly one literal PRODUCTS array in Products.tsx.");
  }
  return declarations[0].initializer;
}

function safeHref(href, productId) {
  // The source currently stores root-relative routes. Requiring that form both
  // preserves those routes and prevents script, protocol-relative, or external URLs.
  if (!href.startsWith("/") || href.startsWith("//") || /^\s*javascript\s*:/i.test(href)) {
    throw new Error(`PRODUCTS entry "${productId}" has an unsafe or unsupported ctaHref.`);
  }
  return href;
}

function toOffering(node, sourceFile) {
  if (!ts.isObjectLiteralExpression(node)) {
    throw new Error("Every PRODUCTS entry must be a literal object.");
  }

  const id = propertyString(node, "id", sourceFile);
  const status = propertyString(node, "group", sourceFile);
  if (!allowedStatuses.has(status)) {
    throw new Error(`PRODUCTS entry "${id}" has unsupported group "${status}".`);
  }

  const specs = literalSpecList(propertyValue(node, "specs", sourceFile), sourceFile, id);
  const bullets = literalBulletList(propertyValue(node, "bullets", sourceFile), sourceFile, id);
  const href = safeHref(propertyString(node, "ctaHref", sourceFile), id);

  return {
    id,
    name: propertyString(node, "name", sourceFile),
    description: propertyString(node, "oneLiner", sourceFile),
    category: propertyString(node, "category", sourceFile),
    href,
    commercialStatus: status,
    pricing: specs.filter(({ label }) => /pricing/i.test(label)),
    licenseNotes: [
      ...specs
        .filter(({ label }) => /licen[cs]|product access|^access$|compression/i.test(label))
        .map(({ label, value }) => `${label}: ${value}`),
      ...bullets.filter((bullet) => /licen[cs]/i.test(bullet)),
    ],
    evidenceBoundary: [
      ...specs
        .filter(({ label, value }) =>
          /\bnot\b|boundar|evidence|posture|visibility|certification|establish|provided|claim|readiness|proof status/i.test(
            `${label}: ${value}`,
          ),
        )
        .map(({ label, value }) => `${label}: ${value}`),
      ...bullets.filter((bullet) =>
        /\bnot\b|does not|remain proposed|not automatically|without|no claim/i.test(bullet),
      ),
    ],
  };
}

export function createCatalog(sourceText, sourceHash) {
  const sourceFile = ts.createSourceFile(
    "Products.tsx",
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const products = findProductsArray(sourceFile);
  const offerings = products.elements.map((product) => toOffering(product, sourceFile));
  const ids = new Set();
  for (const offering of offerings) {
    if (ids.has(offering.id)) throw new Error(`Duplicate PRODUCTS id "${offering.id}".`);
    ids.add(offering.id);
  }
  if (offerings.length === 0) throw new Error("PRODUCTS must contain at least one offering.");

  return {
    schemaVersion: 1,
    catalogueType: "commercial-inventory",
    notice:
      "Commercial inventory only. Source categories do not establish install readiness, product entitlements, license grants, or current availability.",
    sourceHash,
    offerings,
  };
}

export function serializeCatalog(catalog) {
  return `${JSON.stringify(catalog, null, 2)}\n`;
}

export async function generateCatalog({ check = false } = {}) {
  const sourceBytes = await readFile(sourcePath);
  const sourceText = sourceBytes.toString("utf8");
  const sourceHash = createHash("sha256").update(sourceBytes).digest("hex");
  const expected = serializeCatalog(createCatalog(sourceText, sourceHash));

  if (check) {
    let actual;
    try {
      actual = await readFile(outputPath, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error("Public product catalog is missing; run `node scripts/generate-product-catalog.mjs`.");
      }
      throw error;
    }
    if (actual !== expected) {
      throw new Error("Public product catalog is stale; run `node scripts/generate-product-catalog.mjs`.");
    }
    return;
  }

  await writeFile(outputPath, expected, "utf8");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  try {
    await generateCatalog({ check });
    console.log(check ? "Product catalog is current." : "Generated public/product-catalog.json.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}