import { createHash, randomUUID } from "node:crypto";

const COLUMNS = `slug, name, tagline, primary_color AS "primaryColor",
  secondary_color AS "secondaryColor", background_color AS "backgroundColor", status, revision`;
const DEFAULTS = { tagline: "", primaryColor: "#1f4d4a",
  secondaryColor: "#c98b3c", backgroundColor: "#f6f3ea" };
const workspace = ({ revision: _revision, ...row }) => ({ ...row, role: "superuser", licensedModules: [] });
const ownerParams = owner => [owner.issuer, owner.subject];
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort()
    .map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function configurationDigest(value) {
  const { slug, name, tagline, primaryColor, secondaryColor, backgroundColor } = value;
  return createHash("sha256").update(canonical({ slug, name, tagline,
    primaryColor, secondaryColor, backgroundColor, licensedModules: [] })).digest("hex");
}
const receipt = row => ({ ...row, createdAt: new Date(row.createdAt).toISOString() });

/** No pg import, pool, DDL, legacy tables, email lookup or owner input from a
 * request. pool must provide query/connect and pg's parameterized protocol.
 * The host uses a non-owning role with only the documented schema privileges.
 */
export function createComposerRepository(pool) {
  if (typeof pool?.query !== "function" || typeof pool?.connect !== "function") {
    throw Error("composer_repository_invalid");
  }
  async function transaction(fn, readOnly = false) {
    const client = await pool.connect();
    try {
      await client.query(readOnly ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* Preserve generic upstream error handling. */ }
      throw error;
    } finally { client.release(); }
  }
  async function audit(client, owner, slug, revision, action, details) {
    const result = await client.query(`INSERT INTO gp_composer.audit
      (id, workspace_slug, actor_issuer, actor_subject, revision, action, details)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)
      RETURNING id, action, workspace_slug AS target, details, created_at AS "createdAt"`,
    [randomUUID(), slug, ...ownerParams(owner), revision, action, JSON.stringify(details)]);
    return receipt(result.rows[0]);
  }
  return {
    async ready() {
      const result = await pool.query(`SELECT version FROM gp_composer.schema_version
        WHERE profile=$1 AND version=1`, ["composer-workspace"]);
      if (result.rows.length !== 1) return false;
      await pool.query(`SELECT w.owner_issuer, w.owner_subject, w.slug, w.name, w.tagline,
        w.primary_color, w.secondary_color, w.background_color, w.status, w.revision,
        a.id, a.workspace_slug, a.actor_issuer, a.actor_subject, a.revision, a.action, a.details, a.created_at
        FROM gp_composer.workspaces w LEFT JOIN gp_composer.audit a ON a.workspace_slug=w.slug
        WHERE FALSE`);
      return true;
    },
    async list(owner) {
      const result = await pool.query(`SELECT slug, name, status FROM gp_composer.workspaces
        WHERE owner_issuer=$1 AND owner_subject=$2 ORDER BY created_at DESC, slug LIMIT 5`,
      ownerParams(owner));
      return result.rows.map(row => ({ ...row, role: "superuser" }));
    },
    async get(owner, slug) {
      return transaction(async client => {
        const result = await client.query(`SELECT ${COLUMNS} FROM gp_composer.workspaces
          WHERE owner_issuer=$1 AND owner_subject=$2 AND slug=$3`, [...ownerParams(owner), slug]);
        if (!result.rows[0]) return null;
        const ws = workspace(result.rows[0]);
        const events = await client.query(`SELECT id, action, workspace_slug AS target, details,
          created_at AS "createdAt" FROM gp_composer.audit
          WHERE workspace_slug=$3 AND actor_issuer=$1 AND actor_subject=$2
          ORDER BY revision DESC LIMIT 30`, [...ownerParams(owner), slug]);
        const governance = events.rows.map(receipt);
        const digest = configurationDigest(ws);
        const approval = governance.find(event => event.action === "workspace_launch_approved");
        return { workspace: ws, governance, currentConfigurationDigest: digest,
          launchApprovalMatchesCurrentConfiguration: ws.status === "active" &&
            approval?.details?.configurationDigest === digest };
      }, true);
    },
    async create(owner, slug, input) {
      try {
        return await transaction(async client => {
          // Serialize per stable identity so concurrent creates cannot exceed 5.
          await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
            [JSON.stringify(ownerParams(owner))]);
          const count = await client.query(`SELECT count(*) AS n FROM gp_composer.workspaces
            WHERE owner_issuer=$1 AND owner_subject=$2`, ownerParams(owner));
          if (Number(count.rows[0].n) >= 5) return { conflict: "workspace_limit_reached" };
          const brand = { ...DEFAULTS, ...input };
          const result = await client.query(`INSERT INTO gp_composer.workspaces
            (slug, owner_issuer, owner_subject, name, tagline, primary_color, secondary_color, background_color)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${COLUMNS}`,
          [slug, ...ownerParams(owner), input.name.trim(), brand.tagline.trim(),
            brand.primaryColor, brand.secondaryColor, brand.backgroundColor]);
          await audit(client, owner, slug, result.rows[0].revision, "workspace_self_created",
            { licensedProductAccessGranted: false, profile: "composer-workspace-v1" });
          return { workspace: workspace(result.rows[0]) };
        });
      } catch (error) {
        if (error?.code === "23505") return { conflict: "customer_slug_already_registered" };
        throw error;
      }
    },
    async update(owner, slug, input) {
      return transaction(async client => {
        const current = await client.query(`SELECT ${COLUMNS} FROM gp_composer.workspaces
          WHERE owner_issuer=$1 AND owner_subject=$2 AND slug=$3 FOR UPDATE`,
        [...ownerParams(owner), slug]);
        if (!current.rows[0]) return null;
        const brand = { ...current.rows[0], ...input };
        const result = await client.query(`UPDATE gp_composer.workspaces SET
          name=$4, tagline=$5, primary_color=$6, secondary_color=$7, background_color=$8,
          status='onboarding', revision=revision+1, updated_at=CURRENT_TIMESTAMP
          WHERE owner_issuer=$1 AND owner_subject=$2 AND slug=$3 RETURNING ${COLUMNS}`,
        [...ownerParams(owner), slug, brand.name.trim(), brand.tagline.trim(),
          brand.primaryColor, brand.secondaryColor, brand.backgroundColor]);
        const ws = workspace(result.rows[0]);
        const record = await audit(client, owner, slug, result.rows[0].revision, "workspace_brand_updated",
          { configurationDigest: configurationDigest(ws), licensedProductAccessGranted: false });
        return { workspace: ws, receipt: record };
      });
    },
    async launch(owner, slug) {
      return transaction(async client => {
        const current = await client.query(`SELECT ${COLUMNS} FROM gp_composer.workspaces
          WHERE owner_issuer=$1 AND owner_subject=$2 AND slug=$3 FOR UPDATE`,
        [...ownerParams(owner), slug]);
        if (!current.rows[0]) return null;
        const result = await client.query(`UPDATE gp_composer.workspaces
          SET status='active', revision=revision+1, updated_at=CURRENT_TIMESTAMP
          WHERE owner_issuer=$1 AND owner_subject=$2 AND slug=$3 RETURNING ${COLUMNS}`,
        [...ownerParams(owner), slug]);
        const ws = workspace(result.rows[0]);
        const record = await audit(client, owner, slug, result.rows[0].revision, "workspace_launch_approved",
          { configurationDigest: configurationDigest(ws), scope: "application-workspace-only",
            nativeAcceptance: false, licensedProductAccessGranted: false });
        return { workspace: ws, receipt: record,
          launchUrl: `/sovereign-wl-composer/workspace.html?workspace=${encodeURIComponent(slug)}` };
      });
    },
  };
}
